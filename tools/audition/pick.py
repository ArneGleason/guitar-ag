"""Short contact solve for the offline identity test. All units are SI."""
from dataclasses import dataclass

import numpy as np

from physics import LENGTH, PICK, RATE, free_motion, pickup_4x, system


@dataclass(frozen=True)
class Stroke:
    speed: float = 1.05
    stiffness: float = 1050.
    slip: float = .00062
    edge: float = .000085
    pick: float = PICK


def contact(planes, stroke, *, state=None, approach=0):
    """A moving, massless spring pushes both axes through one contact.

    The pick starts to slip at a trial flexion. Approximate the receding
    edge by a parabola in hand travel. Separate as soon as compression
    vanishes. Never pull the string back along with the pick.
    """
    if min(stroke.speed, stroke.stiffness, stroke.slip, stroke.edge) <= 0:
        raise ValueError('Pick parameters must be positive')
    dt = 1/(4*RATE)
    # The static solver's 0.65 N load gives the contact projection by
    # virtual work. Include the support coordinate, which has zero load.
    drive = np.stack([force/.65 for _, _, force, _ in planes])
    k = np.stack([stiffness for stiffness, _, _, _ in planes])
    loss = np.stack([d for _, d, _, _ in planes])
    sensor = np.stack([s for _, _, _, s in planes])
    if state is None:
        q, v = np.zeros_like(drive), np.zeros_like(drive)
    else:
        q, v = np.split(state.copy(), 2, axis=1)
        if approach <= 0 or -approach*dt*stroke.speed > np.sum(drive*q):
            raise ValueError('Approach must start clear of the ringing string')
    acceleration = np.zeros_like(q)
    edge_start = None
    history = []
    forces = []
    for i in range(round(.02/dt)):
        hand = (i-approach)*dt*stroke.speed
        flex = hand - np.sum(drive*q)
        if edge_start is None and flex >= stroke.slip:
            edge_start = hand
        if edge_start is not None:
            flex -= stroke.slip*((hand-edge_start)/stroke.edge)**2
        force = stroke.stiffness*max(0., flex)
        # Velocity Verlet with the final half of viscous damping implicit.
        load = force*drive - (k @ q[..., None])[..., 0]
        if i:
            v = (v + .5*dt*(acceleration + load))/(1 + dt*loss)
        acceleration = load - 2*loss*v
        # On a re-pick the string may be moving away from the pick.
        # Allow gaps during approach, ending only once it slips off the edge.
        if i and force == 0 and (state is None or edge_start is not None):
            return np.array(history).T, q, v, np.array(forces)
        history.append((np.sum(sensor*v), np.sum(sensor*q)))
        forces.append(force)
        q += dt*v + .5*dt**2*acceleration
    raise ValueError('Pick failed to release within 20 ms')


# Sixteenths at 120 bpm. Same gesture for every tone. Position offsets are
# fractions of the open scale measured from the saddle.
GESTURE = (
    (0, 'down', 1.05, .00062, 0.),
    (2, 'up',    .91, .00047, .003),
    (4, 'down', 1.13, .00067, -.002),
    (7, 'up',    .86, .00043, .002),
    (8, 'down', 1.09, .00064, -.001),
)
PHRASE_SAMPLES = round(2.35*RATE)


def repick(string, length, pick, pickup, *, gesture=GESTURE, samples=PHRASE_SAMPLES,
           split=False, step_samples=RATE/8):
    """One continuous fretted string, including motion during each approach."""
    approach = round(.003*4*RATE)
    starts = [round(step*4*step_samples) - (approach if i else 0)
              for i,(step,*_) in enumerate(gesture)] + [4*samples]
    if not gesture or starts[0] != 0:
        raise ValueError('The first stroke must start on beat one')
    state = None
    signal = []
    for i,(_, direction, speed, slip, offset) in enumerate(gesture):
        stroke = Stroke(speed=speed, slip=slip, pick=pick+offset)
        planes = [system([string], direction, axis, pickup, False,
                         length=length, pick=stroke.pick, split=split) for axis in range(2)]
        attack, q, v, _ = contact(planes, stroke, state=state, approach=approach if i else 0)
        steps = starts[i+1]-starts[i]-attack.shape[1]
        rings, states = zip(*(free_motion(k, loss, sensor, np.r_[q[j], v[j]], 4, 0.,
                                        until_contact=steps)
                              for j,(k, loss, _, sensor) in enumerate(planes)))
        signal.extend([attack, sum(rings)])
        state = np.stack(states)
    # One pickup and one decimation over the entire run. No per-note fades.
    velocity, position = np.concatenate(signal, axis=1)
    return pickup_4x(velocity, position, 0.)


def pluck(string, direction, samples, *, pickup, length, neck_mode=False,
          energy_loss=0., field_gradient=0., stroke=Stroke(), split=False, settle=None):
    if settle is not None and not split:
        raise ValueError('Settling requires side modes')
    if not 0 < stroke.pick*LENGTH < length:
        raise ValueError('Pick outside the speaking length')
    planes = [system([string], direction, axis, pickup, False, length=length,
                     neck_mode=neck_mode, pick=stroke.pick, split=split) for axis in range(2)]
    attack, q, v, _ = contact(planes, stroke)
    ring = sum(free_motion(k, loss, sensor, np.r_[q[i], v[i]], 4,
                           energy_loss if i == 0 else 0., samples, settle=settle)
               for i, (k, loss, _, sensor) in enumerate(planes))
    velocity, position = np.concatenate((attack, ring), axis=1)[:, :4*samples]
    return pickup_4x(velocity, position, field_gradient)
