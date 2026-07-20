# /// script
# requires-python = ">=3.10"
# dependencies = [
#   "numpy",
#   "jax-md @ git+https://github.com/jax-md/jax-md",
# ]
# ///
"""Hessian of EDIP silicon.

One Hessian-vector product per basis vector; under jit the loop over the 3N
basis vectors unrolls into the jaxpr, which is where compile time blows up.
The jacfwd gradient of a scalar loss adds one more derivative on top.

Run: uv run edip_hessian.py [n_cells]
"""
from jax import config

config.update('jax_enable_x64', True)

import sys
import time
from functools import partial

import numpy as onp
import jax
import jax.numpy as jnp
from jax_md import space, energy
from jax_md.util import f64

# Si diamond, n x n x n conventional cells of 8 atoms, fractional coordinates.
N_CELLS = int(sys.argv[1]) if len(sys.argv) > 1 else 3
UNIT_CELL = onp.array([[0.25, 0.75, 0.25], [0.00, 0.00, 0.50],
                       [0.25, 0.25, 0.75], [0.00, 0.50, 0.00],
                       [0.75, 0.75, 0.75], [0.50, 0.00, 0.00],
                       [0.75, 0.25, 0.25], [0.50, 0.50, 0.50]])
shifts = onp.array(list(onp.ndindex((N_CELLS,) * 3)))
R = jnp.array(((UNIT_CELL[None] + shifts[:, None]) / N_CELLS).reshape(-1, 3),
              f64)
BOX = jnp.array(onp.eye(3) * N_CELLS * 5.43, f64)

displacement, _ = space.periodic_general(BOX)
neighbor_fn, _ = energy.edip_neighbor_list(displacement, BOX)
NBRS = neighbor_fn.allocate(R)


def hessian(energy_fn, R):
  """One hvp per position component; the loop unrolls under jit."""
  _, hvp = jax.linearize(jax.grad(energy_fn), R)
  basis = jnp.eye(R.size).reshape(-1, *R.shape)
  return jnp.stack([hvp(e) for e in basis]).reshape(R.shape + R.shape)


def loss(params):
  _, energy_fn = energy.edip_neighbor_list(displacement, BOX,
                                           A=params[0], lam=params[1])
  H = hessian(partial(energy_fn, neighbor=NBRS), R)
  return jnp.sum(H ** 2)


def bench(name, fn, x, n_repeat=10):
  t0 = time.perf_counter()
  lowered = jax.jit(fn).lower(x)
  t_trace = time.perf_counter() - t0
  t0 = time.perf_counter()
  compiled = lowered.compile()
  t_compile = time.perf_counter() - t0
  compiled(x).block_until_ready()
  t0 = time.perf_counter()
  for _ in range(n_repeat):
    out = compiled(x).block_until_ready()
  t_run = (time.perf_counter() - t0) / n_repeat
  with open(f'{name}.mlir', 'w') as f:
    f.write(lowered.as_text())
  print(f'{name}: trace {t_trace:8.2f} s, compile {t_compile:8.2f} s, '
        f'run {t_run * 1e3:8.2f} ms, wrote {name}.mlir')
  return out


if __name__ == '__main__':
  print(f'jax {jax.__version__} on {jax.devices()[0].platform}, '
        f'{R.shape[0]} atoms')
  params = jnp.array([7.9821730, 1.4533108], f64)  # EDIP A and lambda
  bench('hessian_loss', loss, params)
  bench('hessian_grad', jax.jacfwd(loss), params)  # one more derivative
