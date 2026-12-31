"""Dessine le logo de Lola : un L fait des cases d'un tableau, avec l'ondulation d'un drapeau."""
import math, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
OR, PE, AU = "#FF5000", "#FFE3D3", "#2B1038"
def case(l, c, pas=28.5, x0=22, y0=21, onde=4.2):
    def p(u, v):
        x, y = x0 + (c + u) * pas, y0 + (l + v) * pas
        return x + onde * math.sin((y - y0) / (3 * pas) * 2 * math.pi) , y - onde * math.sin((x - x0) / (3 * pas) * 2 * math.pi)
    n = 6; b = [(i / n, 0) for i in range(n)] + [(1, i / n) for i in range(n)] + [(1 - i / n, 1) for i in range(n)] + [(0, 1 - i / n) for i in range(n)]
    return "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in (p(*q) for q in b)) + "Z"
def cases(a, b): 
    f = [(0, 0, a), (1, 0, b), (2, 0, a), (2, 1, b), (2, 2, a)]
    return "".join(f'<path fill="{k}" d="{case(l, c)}"/>' for l, c, k in f)
svg = lambda corps, vb="0 0 128 128": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{corps}</svg>'
fond = lambda k: f'<rect width="128" height="128" rx="29" fill="{k}"/>'
(R / "icons/icone.svg").write_text(svg(fond(AU) + cases(OR, PE)))
(R / "marque/symbole-fond-clair.svg").write_text(svg(cases(OR, AU), "14 14 100 100"))
(R / "marque/symbole-fond-sombre.svg").write_text(svg(cases(OR, PE), "14 14 100 100"))
(R / "marque/icone-orange.svg").write_text(svg(fond(OR) + cases(AU, "#FFFFFF")))
