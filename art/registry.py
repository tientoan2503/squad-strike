"""Model functions by the kind of box or decor they draw.
A box model gets the size of its collision box (w, h, d) and must fill it. Local frame: origin at the middle of the floor of the box."""
BOX, DECOR = {}, {}

def box(*names):
    def f(fn):
        for n in names: assert n not in BOX, n; BOX[n] = fn
        return fn
    return f
def decor(*names):
    def f(fn):
        for n in names: assert n not in DECOR, n; DECOR[n] = fn
        return fn
    return f
