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


def modes(string, pickup, angle, plane):
    """Mass-normalised stiff-string coordinates, x measured from the saddle."""
    n = np.arange(1, min(60, int(11500 / string.hz)) + 1)
    mass = string.tension / (2 * LENGTH * string.hz) ** 2 * LENGTH / 2
    k = n * np.pi
    omega = 2 * np.pi * string.hz * n * np.sqrt(
        (1 + string.stiffness * n**2) / (1 + string.stiffness))
    # Boundary reaction T * dy/dx. The two axes see different support losses.
    reaction = string.tension * k / LENGTH / np.sqrt(mass)
    loss = string.loss * (1 if plane == 0 else .54) + .022*n + .0018*n**2
    # Additional mode-dependent loss inside the equations of motion.
    # Anchor n=1 so the decay comparison leaves its loss coefficient alone.
    loss += string.extra_loss * (n**2 - 1)
    # Release a string displaced by a point force, with no additive attack.
    force = .65 * np.sin(k * PICK) * np.cos(angle - plane*np.pi/2) / np.sqrt(mass)
    # Average string velocity over two coil footprints. The field is more
    # sensitive along one axis. Keep this linear for the superposition test.
    aperture = np.sinc(.018*n)
    coil = np.sin(k * pickup) * np.cos(k * .023) * aperture
    readout = string.flux * coil * (1 if plane == 0 else .32) / np.sqrt(mass)
    return omega, reaction, loss, force, readout


def motion(strings, direction, plane, pickup, shared, muted=(), listen=None, neck_mode=False,
           primary_loss=0., oversample=1):
    """Solve q'' + D q' + K q = 0 after removing the static pick load.

    The massless support deflects under total string reaction. Eliminating
    that displacement gives a rank-one stiffness correction -g g^T/k.
    Separate supports retain the exact same self-compliance. Only the
    off-diagonal *between-string* terms change in the shared comparison.
    """
    angle = np.deg2rad(53 if direction == 'down' else -38)
    sections = [modes(s, pickup, angle, plane) for s in strings]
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
    count = len(loss)
    zero = np.zeros_like(stiffness)
    matrix = np.block([[zero, np.eye(count)], [-stiffness, -np.diag(2*loss)]])
    poles, vectors = np.linalg.eig(matrix)
    if np.max(poles.real) >= 0 or np.max(poles.imag) >= RATE*np.pi:
        raise ValueError('Unstable or aliased string')
    initial = np.r_[np.linalg.solve(stiffness, force), np.zeros(count)]
    weights = np.linalg.solve(vectors, initial) * (sensor @ vectors[count:])
    positive = poles.imag > 0
    poles, weights = poles[positive], 2*weights[positive]
    # Factor the exact exponential solution into blocks for fast offline evaluation.
    block = 512
    rate, length = RATE*oversample, SAMPLES*oversample
    starts = np.arange(0, length, block)
    outer = np.exp(np.outer(starts/rate, poles)) * weights
    inner = np.exp(np.outer(poles, np.arange(block)/rate))
    velocity = (outer @ inner).real.ravel()[:length]
    if oversample == 1:
        return velocity
    # Each mode's velocity coefficient is its displacement coefficient times
    # its complex pole. Recover excursion without integrating a finite clip.
    position = ((outer/poles) @ inner).real.ravel()[:length]
    return np.stack((velocity, position))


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
    # Trial flux derivative along the effective sensing direction, per metre.
    voltage = velocity * np.exp(field_gradient * position)
    t = np.arange(-96, 97)
    kernel = .22*np.sinc(.22*t)*np.kaiser(len(t), 8.)
    return np.convolve(voltage, kernel/kernel.sum(), mode='same')[::factor]
