"""Offline string experiment. No recorded audio is used here."""
from dataclasses import dataclass

import numpy as np

RATE = 44100
SAMPLES = 5 * RATE
LENGTH = .648
PICK = .14
NECK = .235


@dataclass(frozen=True)
class String:
    hz: float
    tension: float
    stiffness: float
    loss: float
    flux: float
    extra_loss: float = 0.0


# Trial parameters for wound and plain strings, not measurements of the EVH.
LOW = String(82.40689, 73, .000105, .21, 2.5)
HIGH = String(329.62756, 59, .000020, .95, 1.0)


def modes(string, pickup, angle, plane, length=LENGTH, pick=PICK, split=False):
    """Mass-normalised stiff-string coordinates, x measured from the saddle."""
    n = np.arange(1, min(60, int(11500 / string.hz)) + 1)
    mass = string.tension / (2 * length * string.hz) ** 2 * length / 2
    k = n * np.pi
    omega = 2 * np.pi * string.hz * n * np.sqrt(
        (1 + string.stiffness * n**2) / (1 + string.stiffness))
    # Boundary reaction T * dy/dx. The two axes see different support losses.
    reaction = string.tension * k / length / np.sqrt(mass)
    loss = string.loss * (1 if plane == 0 else .54) + .022*n + .0018*n**2
    # Additional mode-dependent loss inside the equations of motion.
    # Anchor n=1 so the decay comparison leaves its loss coefficient alone.
    loss += string.extra_loss * (n**2 - 1)
    # Release a string displaced by a point force, with no additive attack.
    # Pickup, coils and picking hand remain at physical distances from the bridge.
    scale = LENGTH / length
    force = .65 * np.sin(k * pick * scale) * np.cos(angle - plane*np.pi/2) / np.sqrt(mass)
    # Average string velocity over two coil footprints. The field is more
    # sensitive along one axis. Keep this linear for the superposition test.
    aperture = np.sinc(.018*n * scale)
    coil = np.sin(k * pickup * scale) * np.cos(k * .023 * scale) * aperture
    readout = string.flux * coil * (1 if plane == 0 else .32) / np.sqrt(mass)
    if split:
        # Test the older modal-cluster idea inside the mechanical solve.
        # Split participation, not the output signal. Normalised projections
        # keep the original coupling when both poles have identical frequency.
        use = (n >= 4) & (n <= 16)
        # True preserves the original 0121 experiment. A fractional split
        # scales participation in both the driving and sensing projections.
        if not 0 < split <= 1:
            raise ValueError('Side-mode amount must be between zero and one')
        share = .22*split
        def project(x):
            return np.r_[x*np.where(use, np.sqrt(1-share), 1.), x[use]*np.sqrt(share)]
        ratio = 1.0035 + .00025*n[use]
        return (np.r_[omega, omega[use]*ratio], project(reaction),
                np.r_[loss,loss[use]], project(force), project(readout))
    return omega, reaction, loss, force, readout


def energy_drag(poles, modal_velocity, coefficient, rate, length):
    """Slow amplitude and extra loss rate for one plane of a single string.

    Approximate the cycle-averaged mechanical energy by summing modes in
    mass-normalised coordinates. Each positive pole has a conjugate partner.
    For undisturbed energy E0 and amplitude scale s, ds/dt = -k E0 s^3.
    Integrate each exponential analytically on a 0.5 ms control grid.
    """
    energy = 2*np.sum(abs(modal_velocity)**2, axis=0)
    decay = 2*poles.real
    grid = np.arange(0, length/rate + .0005, .0005)
    change = np.expm1(np.outer(grid, decay))
    integral = change @ (energy/decay)
    power_scale = 1 / (1 + 2*coefficient*integral)
    loss = coefficient * ((change+1) @ energy) * power_scale
    time = np.arange(length)/rate
    return np.interp(time, grid, np.sqrt(power_scale)), np.interp(time, grid, loss)


def system(strings, direction, plane, pickup, shared, muted=(), listen=None, neck_mode=False,
           primary_loss=0., length=LENGTH, pick=PICK, split=False):
    """Build the mechanical system shared by static and moving plucks.

    The massless support deflects under total string reaction. Eliminating
    that displacement gives a rank-one stiffness correction -g g^T/k.
    Separate supports retain the exact same self-compliance. Only the
    off-diagonal *between-string* terms change in the shared comparison.
    """
    angle = np.deg2rad(53 if direction == 'down' else -38)
    if split and (neck_mode or len(strings)!=1):
        raise ValueError('Split modes are for the single fixed-end trial')
    sections = [modes(s, pickup, angle, plane, length, pick, split) for s in strings]
    w, g, loss, force, sensor = map(np.concatenate, zip(*sections))
    if plane == 0:
        loss += primary_loss
    ids = np.concatenate([np.full(len(m[0]), i) for i, m in enumerate(sections)])
    force[np.isin(ids, muted)] = 0
    if listen is not None:
        sensor[ids != listen] = 0
    compliance = 1 / (180000 if plane == 0 else 680000)
    change = np.outer(g, g) * compliance
    if not shared:
        change[ids[:, None] != ids[None, :]] = 0
    stiffness = np.diag(w**2) - change
    if neck_mode:
        if len(strings) != 1:
            raise ValueError('The neck probe is for one open string')
        # Trial mass/spring/dashpot at the opposite end from the saddle.
        # In mass-normalised coordinates the reaction has the opposite-end
        # slope of each sine mode. Both directions of coupling must agree.
        mass, hz, quality = .055, 670., 4.
        omega = 2*np.pi*hz
        coupling = g * (-1.)**np.arange(1, len(g)+1) / np.sqrt(mass)
        stiffness = np.block([[stiffness, coupling[:,None]],
                              [coupling[None,:], np.array([[omega**2]])]])
        loss = np.r_[loss, omega/(2*quality)]
        force = np.r_[force, 0.]
        sensor = np.r_[sensor, 0.]
    return stiffness, loss, force, sensor


def motion(strings, direction, plane, pickup, shared, oversample=1, energy_loss=0., **kwargs):
    if energy_loss and (energy_loss < 0 or len(strings) != 1):
        raise ValueError('Energy loss needs a single string and nonnegative damping')
    stiffness, loss, force, sensor = system(strings, direction, plane, pickup, shared, **kwargs)
    initial = np.r_[np.linalg.solve(stiffness, force), np.zeros(len(loss))]
    return free_motion(stiffness, loss, sensor, initial, oversample,
                       energy_loss if plane == 0 else 0.)


def beat_curve(time, tau):
    """Integrated relative time and rate for the side of each modal pair."""
    if not np.isfinite(tau) or tau <= 0:
        raise ValueError('Settling time must be positive')
    change = np.expm1(-time/tau)
    return -.875*(time + tau*change), .875*change


def settling_motion(poles, weights, rate, length, tau):
    """One-shot approximation with fixed mode shapes after the pick slips.

    The sorted positive poles start with three singles, followed by pairs
    4–16. Only the higher member moves. Keep its initial displacement and
    velocity, then ease the spacing toward 1/8 of its actual coupled gap.
    """
    order = np.argsort(poles.imag)
    side = order[4:29:2]
    gaps = (poles[side] - poles[order[3:28:2]]).imag
    if len(side) != 13 or np.any(gaps <= 0) or np.any(gaps > .03*poles[side].imag):
        raise ValueError('Expected thirteen ordered side-mode pairs')
    time = np.arange(length)/rate
    delay, drift = beat_curve(time, tau)
    vx = np.zeros((2, length))
    for i, gap in zip(side, gaps):
        # Integrate frequency to preserve phase, then differentiate the
        # displacement for pickup velocity including its changing frequency.
        p = poles[i]
        q = (weights[i]/p)*np.exp(p*time + 1j*gap*delay)
        vx[0] += p.real*q.real - (p.imag + gap*drift)*q.imag
        vx[1] += q.real
    return side, vx


def free_motion(stiffness, loss, sensor, initial, oversample, energy_loss, samples=SAMPLES,
                *, until_contact=None, settle=None):
    """Solve the free ring. For re-picks return the full state after exactly
    until_contact oversampled steps, excluding that boundary from the audio.
    """
    count = len(loss)
    zero = np.zeros_like(stiffness)
    matrix = np.block([[zero, np.eye(count)], [-stiffness, -np.diag(2*loss)]])
    poles, vectors = np.linalg.eig(matrix)
    if np.max(poles.real) >= 0 or np.max(poles.imag) >= RATE*np.pi:
        raise ValueError('Unstable or aliased string')
    excitation = np.linalg.solve(vectors, initial)
    rate, length = RATE*oversample, samples*oversample
    if until_contact is not None:
        if energy_loss or until_contact <= 0:
            raise ValueError('Re-picks require a positive linear free-ring interval')
        length = until_contact
        next_state = (vectors @ (excitation*np.exp(poles*(length/rate)))).real
    weights = excitation * (sensor @ vectors[count:])
    positive = poles.imag > 0
    poles, weights = poles[positive], 2*weights[positive]
    if settle is not None:
        if until_contact is not None or energy_loss:
            raise ValueError('Settling is for a single linear release')
        side, moving = settling_motion(poles, weights, rate, length, settle)
        weights[side] = 0
    # Factor the exact exponential solution into blocks for fast offline evaluation.
    block = 512
    starts = np.arange(0, length, block)
    outer = np.exp(np.outer(starts/rate, poles)) * weights
    inner = np.exp(np.outer(poles, np.arange(block)/rate))
    velocity = (outer @ inner).real.ravel()[:length]
    if settle is not None:
        velocity += moving[0]
    if oversample == 1 and not energy_loss and until_contact is None:
        return velocity
    # Each mode's velocity coefficient is its displacement coefficient times
    # its complex pole. Recover excursion without integrating a finite clip.
    position = ((outer/poles) @ inner).real.ravel()[:length]
    if settle is not None:
        position += moving[1]
    if until_contact is not None:
        return np.stack((velocity, position)), next_state
    if energy_loss:
        # Compute loss from mechanical motion before any pickup weighting.
        modal_velocity = vectors[count:, positive] * excitation[positive]
        scale, loss_rate = energy_drag(poles, modal_velocity, energy_loss, rate, length)
        # d(s*x)/dt includes the change in amplitude as the string settles.
        velocity = scale * (velocity - loss_rate*position)
        position *= scale
    return velocity if oversample == 1 else np.stack((velocity, position))


def model(strings, direction, axes=2, shared=False, pickup=NECK, release_samples=19,
          field_gradient=0., **kwargs):
    if release_samples < 3:
        raise ValueError('Pick release needs at least three samples')
    if field_gradient and (len(strings) != 1 or strings[0].flux != 1.):
        raise ValueError('Field trial needs a single string with unit flux scale')
    factor = 4 if field_gradient else 1
    v = sum(motion(strings, direction, axis, pickup, shared, oversample=factor, **kwargs)
            for axis in range(axes))
    # A short, smooth release of the pick load instead of an instantaneous step.
    release = np.hanning(release_samples)
    if not field_gradient:
        return np.convolve(v, release/release.sum())[:SAMPLES]

    # Same release times at 4x. Prior to release the loaded string is still
    # and holds its initial displacement. Apply the pickup law after release.
    taps = np.zeros((release_samples-1)*factor+1)
    taps[::factor] = release/release.sum()
    velocity = np.convolve(v[0], taps)[:len(v[0])]
    position = np.convolve(np.pad(v[1], (len(taps)-1, 0), mode='edge'), taps, 'valid')
    return pickup_4x(velocity, position, field_gradient)


def pickup_4x(velocity, position, field_gradient):
    # Trial flux derivative along the effective sensing direction, per metre.
    voltage = velocity * np.exp(field_gradient * position)
    t = np.arange(-96, 97)
    kernel = .22*np.sinc(.22*t)*np.kaiser(len(t), 8.)
    return np.convolve(voltage, kernel/kernel.sum(), mode='same')[::4]
