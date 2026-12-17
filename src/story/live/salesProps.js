import { Group, DoubleSide } from 'three';
import { SIGNS } from '../../data/storyLines.js';
import { box, cyl, std, V } from '../kit.js';
import { signTexture, signPlane, woodTexture } from '../paint.js';

export function buildSalesProps(root, mark) {
  const group = new Group();
  group.name = 'Sales Rep 101 stage props';
  root.add(group);

  const desk = new Group(), chair = new Group(), lamp = new Group(), clipboard = new Group();
  group.add(desk);
  desk.add(chair, lamp, clipboard);

  const wood = std({ map: woodTexture(171, '#6a4a2a'), roughness: .55 });
  const metal = std({ color: 0x343838, roughness: .5, metalness: .32 });
  const fabric = std({ color: 0x513833, roughness: .92 });
  const green = std({ color: 0x286141, roughness: .41, metalness: .3 });
  box(1.64, .07, .76, wood, 0, .75, 0, { parent: desk });
  for (const x of [-.67, .67]) box(.18, .72, .72, wood, x, .36, 0, { parent: desk });
  box(1.27, .32, .06, wood, 0, .55, -.31, { parent: desk });
  box(.47, .085, .42, fabric, 0, .46, 0, { parent: chair });
  box(.43, .34, .07, fabric, 0, .68, -.225, { parent: chair });
  cyl(.032, .042, .36, metal, 0, .24, 0, { parent: chair, seg: 8 });
  for (let i = 0; i < 5; i++) {
    const angle = i * 2 * Math.PI / 5;
    const leg = box(.25, .034, .045, metal, .12 * Math.cos(angle), .06, -.12 * Math.sin(angle), { parent: chair });
    leg.rotation.y = angle;
  }

  cyl(.075, .09, .035, green, 0, .02, 0, { parent: lamp, seg: 10 });
  cyl(.012, .012, .32, metal, 0, .18, 0, { parent: lamp, seg: 8 });
  const shade = cyl(.043, .103, .092, green, .018, .34, .022, { parent: lamp, seg: 10 });
  const bulb = cyl(.022, .029, .048, std({ color: 0xf9e5b8 }), .018, .29, .022, { parent: lamp, seg: 8 });
  shade.rotation.x = bulb.rotation.x = -.35;
  lamp.position.set(-.49, .786, -.15);

  function print(parent, lines, size, bg, fg, font) {
    const page = signPlane(signTexture(lines, { w: 512, h: 384, bg, fg, font, weight: '700' }), ...size);
    page.material.side = DoubleSide;
    page.rotation.x = -Math.PI / 2;
    parent.add(page);
    return page;
  }
  const brochure = print(desk, SIGNS.brochureFront, [.27, .34], '#a3261c', '#f2e6c8', 'Oswald');
  const brochureBack = print(desk, SIGNS.brochureBack, [.27, .34], '#f2e6c8', '#2a2219', 'Special Elite');
  box(.28, .014, .34, wood, 0, .01, 0, { parent: clipboard });
  box(.11, .017, .042, metal, 0, .028, -.15, { parent: clipboard });
  box(.235, .002, .294, std({ color: 0xf7f4ea }), 0, .021, 0, { parent: clipboard });
  const prophecy = print(clipboard, SIGNS.clipboard, [.232, .291], '#f7f4ea', '#271636', 'Caveat');
  prophecy.position.y = .023;
  const loosePage = prophecy.clone();
  group.add(loosePage);
  const pen = cyl(.009, .006, .16, std({ color: 0x211a34, metalness: .55, roughness: .26 }), 0, 0, 0, { parent: group, seg: 8 });
  cyl(.011, .011, .025, metal, 0, .062, 0, { parent: pen, seg: 8 });
  const money = box(.15, .015, .068, std({ color: 0x819063 }), 0, 0, 0, { parent: group });
  const gum = box(.029, .020, .025, std({ color: 0xb67b78 }), 0, 0, 0, { parent: group });

  function reset({ furniture = false, pulled = false, written = false, broken = false } = {}) {
    desk.position.copy(mark).add(V(0, broken ? .81 : 0, 0));
    desk.rotation.set(broken ? -1.38 : 0, 0, 0);
    desk.visible = furniture;
    desk.scale.setScalar(1);
    chair.position.set(0, 0, pulled ? .83 : -.01);
    chair.scale.set(1, pulled ? 1 : .95, 1);
    chair.rotation.y = Math.PI;
    bulb.position.set(.018, written ? .22 : .29, .022);
    brochure.position.set(.29, .789, .12);
    brochureBack.position.copy(brochure.position);
    brochureBack.visible = false;
    brochure.visible = pulled;
    clipboard.position.set(.19, .789, -.10);
    clipboard.visible = written;
    prophecy.visible = written && !broken;
    loosePage.visible = pen.visible = money.visible = gum.visible = false;
  }

  reset();
  return { group, desk, chair, bulb, lamp, brochure, brochureBack, clipboard, prophecy, loosePage, pen, money, gum, reset };
}
