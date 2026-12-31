import { Graphics, Node } from 'cc';
import { color, nodeAt } from './Visuals';

/** The fingertip is the origin, so scaling or nudging the glove keeps its aim. */
export function guideHand(parent: Node): Node {
    const hand = nodeAt(parent, '引导手势', 0, 0, 60, 54, 1, 30 / 54);
    const g = hand.addComponent(Graphics);
    const navy = color('#09182f');
    const shadow = color('#99b6cc');
    const white = color('#f6fbff');

    // Thumb, extended index and palm share a continuous outline.
    g.fillColor = navy;
    g.moveTo(-48, 8);
    g.lineTo(-37, 16);
    g.bezierCurveTo(-28, 22, -21, 13, -29, 7);
    g.lineTo(-7, 7);
    g.bezierCurveTo(-3, 7, 0, 4, 0, 0);
    g.bezierCurveTo(0, -4, -3, -7, -7, -7);
    g.lineTo(-18, -7);
    g.lineTo(-24, -25);
    g.lineTo(-34, -25);
    g.lineTo(-48, -19);
    g.close();
    g.fill();

    g.fillColor = white;
    g.moveTo(-47, 6);
    g.lineTo(-35, 14);
    g.bezierCurveTo(-30, 17, -27, 12, -32, 9);
    g.lineTo(-38, 4);
    g.lineTo(-7, 4);
    g.bezierCurveTo(-2, 4, -2, -4, -7, -4);
    g.lineTo(-26, -4);
    g.lineTo(-32, -22);
    g.lineTo(-47, -16);
    g.close();
    g.fill();

    g.fillColor = shadow;
    g.moveTo(-47, -16);
    g.lineTo(-32, -22);
    g.lineTo(-26, -4);
    g.lineTo(-7, -4);
    g.bezierCurveTo(-5, -4, -3.25, -2.5, -3.25, 0);
    g.lineTo(-7, -1);
    g.lineTo(-27, -1);
    g.lineTo(-34, -17);
    g.lineTo(-47, -13);
    g.close();
    g.fill();

    function panel(tint: typeof navy, x: number, y: number, w: number, h: number, radius: number) {
        g.fillColor = tint;
        g.roundRect(x, y, w, h, radius);
        g.fill();
    }

    // Folded fingers step back towards the wrist.
    for (let i = 0; i < 3; i++) panel(navy, -30 - 2 * i, -14 - 7 * i, 15 - i, 11, 5);
    for (let i = 0; i < 3; i++) {
        const x = -28 - 2 * i, y = -11.5 - 7 * i;
        panel(shadow, x, y, 10 - i, 5.5, 2.75);
        panel(white, x, y + 1.5, 10 - i, 4, 2);
    }

    panel(navy, -60, -23, 16, 34, 4);
    panel(color('#ff943e'), -57, -20, 10, 28, 2);
    panel(color('#ffda88'), -57, 3, 10, 5, 2);
    panel(navy, -56, -15, 8, 4, 2);
    return hand;
}
