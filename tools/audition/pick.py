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


def contact(planes, stroke):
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
    q = np.zeros_like(drive)
    v = np.zeros_like(q)
    acceleration = np.zeros_like(q)
    edge_start = None
    history = []
    forces = []
    for i in range(round(.02/dt)):
        hand = i*dt*stroke.speed
        flex = hand - np.sum(drive*q)
        if edge_start is None and flex >= stroke.slip:
            edge_start = hand
        if edge_start is not None:
            flex -= stroke.slip*((hand-edge_start)/stroke.edge)**2
        force = stroke.stiffness*max(0., flex)
        # Velocity Verlet with the final half of viscous damping implicit.
        load = force*drive - (k @ q[..., None])[..., 0]
        v = (v + .5*dt*(acceleration + load))/(1 + dt*loss)
        acceleration = load - 2*loss*v
        if i and force == 0:
            return np.array(history).T, q, v, np.array(forces)
        history.append((np.sum(sensor*v), np.sum(sensor*q)))
        forces.append(force)
        q += dt*v + .5*dt**2*acceleration
    raise ValueError('Pick failed to release within 20 ms')


def pluck(string, direction, samples, *, pickup, length, neck_mode=False,
          energy_loss=0., field_gradient=0., stroke=Stroke()):
    if not 0 < stroke.pick*LENGTH < length:
        raise ValueError('Pick outside the speaking length')
    planes = [system([string], direction, axis, pickup, False, length=length,
                     neck_mode=neck_mode, pick=stroke.pick) for axis in range(2)]
    attack, q, v, _ = contact(planes, stroke)
    ring = sum(free_motion(k, loss, sensor, np.r_[q[i], v[i]], 4,
                           energy_loss if i == 0 else 0., samples)
               for i, (k, loss, _, sensor) in enumerate(planes))
    velocity, position = np.concatenate((attack, ring), axis=1)[:, :4*samples]
    return pickup_4x(velocity, position, field_gradient)
