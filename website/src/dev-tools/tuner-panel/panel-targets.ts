import {
  cell,
  color,
  colorProperty,
  constant,
  field,
  fine,
  lightDirection,
  motion,
  pair,
  percent,
  property,
  px,
  pxCell,
  pxSlider,
  shareOfMax,
  slider,
  times,
  toggle,
  type NumberFormat,
  type RowSpec,
  type SectionSpec,
  type TargetSpec,
} from './panel-spec';

const RIG = 'light.rig';
const BACKDROP = 'kit.backdrop';
const SURFACE = 'kit.surface';
const RECESS = 'kit.recess';
const RULE = 'kit.rule';
const KEY_BAY = 'kit.keyBay';
const KEY = 'kit.key';
const KNOB = 'kit.knob';
const SLIDER = 'kit.slider';
const SELECTOR = 'kit.selector';
const SCREEN = 'kit.screen';
const METER = 'kit.meter';
const LAMP = 'kit.lamp';
const STRENGTH_MAX = 2;
const BRUSH_MAX = 3;
const BRUSH_SPREAD_MIN = 0.2;
const BRUSH_SPREAD_MAX = 3;
const MULTIPLIER_MAX = 4;
const EDGE_WIDTH: NumberFormat = { min: 0, max: 3, step: 0.05 };
const EXPOSURE: NumberFormat = { min: -1, max: 1, step: 0.1, suffix: 'EV' };
const LIGHT_INTENSITY = shareOfMax({ min: 0.1, max: 20, step: 0.01 }, 1);
const AMBIENT_INTENSITY = shareOfMax({ min: 0.02, max: 2, step: 0.01, curve: 'log' }, 0);
const FALLOFF: NumberFormat = { min: 0, max: 2, step: 0.05, suffix: 'EV' };
const ELEVATION: NumberFormat = { min: 10, max: 90, step: 1, suffix: '°' };
const LIGHT_SIZE: NumberFormat = { min: 2, max: 90, step: 0.1, suffix: '°', curve: 'log' };
const DISTANCE: NumberFormat = { ...times(50, 2), step: 0.1, curve: 'log' };
const SHADOW_DEPTH: NumberFormat = { ...times(4, 0.25), curve: 'log' };
const BEVEL: NumberFormat = { min: 0, max: 8, step: 0.25 };
const GRAIN_SIZE: NumberFormat = { ...px(0.25, 4, 0.05), curve: 'log' };
const GRAIN_RELIEF: NumberFormat = { min: 0, max: 0.15, step: 0.001 };
const TEXTURE_TONE: NumberFormat = { min: 0, max: 0.3, step: 0.005 };
const MOTTLE_SIZE: NumberFormat = { ...px(20, 640, 5), curve: 'log' };
const PART_CONTACT: NumberFormat = { min: 0, max: 3, step: 0.05 };
const SURFACE_CONTACT: NumberFormat = { min: 0, max: 40, step: 0.5 };
const MENU_CONTACT: NumberFormat = { min: 0, max: 20, step: 0.25 };

const SCENE: TargetSpec = {
  id: 'scene',
  label: 'Scene',
  selector: '.hw-Backdrop',
  pages: [
    {
      title: 'Lighting',
      sections: [
        {
          title: 'Tone',
          rows: [
            slider('Exposure', field(RIG, 'exposure'), EXPOSURE),
            slider('Highlights', field(RIG, 'highlights'), percent(STRENGTH_MAX)),
            slider('Shadows', field(RIG, 'shadows'), percent(STRENGTH_MAX)),
          ],
        },
        {
          title: 'Lights',
          tabs: [
            { title: 'Key', rows: lightRows('key') },
            { title: 'Fill', rows: lightRows('fill') },
            {
              title: 'Ambient',
              rows: [
                slider('Intensity', field(RIG, 'ambient.intensity'), AMBIENT_INTENSITY),
                color('Color', field(RIG, 'ambient.color')),
              ],
            },
          ],
        },
        {
          title: 'Shadows',
          rows: [
            color('Color', field(RIG, 'shadow.color')),
            slider('Depth', field(RIG, 'shadow.depth'), SHADOW_DEPTH),
            slider('Occlusion', field(RIG, 'shadow.occlusion'), percent(STRENGTH_MAX)),
          ],
        },
        {
          title: 'Recesses',
          rows: [
            slider('Depth', field(RECESS, 'depth'), fine(1)),
            slider('Highlight', field(RECESS, 'highlight'), fine(1)),
            slider('Shadow', field(RECESS, 'shadow'), fine(1)),
            slider('Edge', field(RECESS, 'edge'), EDGE_WIDTH),
            slider('Softness', field(RECESS, 'softness'), EDGE_WIDTH),
          ],
        },
        {
          title: 'Recess floor',
          rows: [color('Near light', field(RECESS, 'deepFloor')), color('Far from light', field(RECESS, 'floor'))],
        },
      ],
    },
    {
      title: 'Page',
      sections: [
        {
          title: 'Backdrop',
          rows: [color('Color', colorProperty('--page-color')), slider('Glow', field(BACKDROP, 'glow'), fine(0.4))],
        },
        {
          title: 'Layout',
          rows: [
            pair(pxCell('Margin', '--demo-margin', 0, 80), pxCell('Gutter', '--demo-gutter', 16, 72)),
            pair(pxCell('Row gap', '--demo-row-gap', 8, 48), pxCell('Stack gap', '--demo-stack-gap', 8, 40)),
          ],
        },
      ],
    },
  ],
};

const SURFACE_TARGET: TargetSpec = {
  id: 'surface',
  label: 'Surface',
  selector: '.hw-Surface',
  pages: [
    {
      title: 'Material',
      sections: [
        {
          title: 'Finish',
          rows: [
            color('Color', field(SURFACE, 'color')),
            slider('Roughness', field(SURFACE, 'roughness'), fine(1)),
            slider('Metal', field(SURFACE, 'metal'), percent(1)),
            slider('Vignette', field(SURFACE, 'vignette'), fine(STRENGTH_MAX)),
          ],
        },
        grainSection(SURFACE),
        {
          title: 'Mottle',
          rows: [
            slider('Size', field(SURFACE, 'mottle.size'), MOTTLE_SIZE),
            slider('Amount', field(SURFACE, 'mottle.amount'), TEXTURE_TONE),
          ],
        },
      ],
    },
    {
      title: 'Shape',
      sections: [
        {
          rows: [pair(pxCell('Radius', '--surface-radius', 0, 64), pxCell('Padding', '--surface-padding', 12, 64))],
        },
        {
          title: 'Edge',
          rows: [
            slider('Width', field(SURFACE, 'edge.width'), BEVEL),
            slider('Highlight', field(SURFACE, 'edge.highlight'), times(STRENGTH_MAX)),
            slider('Ambient', field(SURFACE, 'edge.ambient'), times(STRENGTH_MAX)),
            slider('Fade start', field(SURFACE, 'edge.fade.start'), percent(1)),
            slider('Fade end', field(SURFACE, 'edge.fade.end'), percent(1)),
          ],
        },
        shadowSection(SURFACE, fine(STRENGTH_MAX)),
        contactSection(SURFACE, 'contact', SURFACE_CONTACT),
      ],
    },
  ],
};

const KNOB_TARGET: TargetSpec = {
  id: 'knob',
  label: 'Knob',
  selector: '.hw-Knob',
  pages: [
    {
      title: 'Knob',
      sections: [
        shadowSection(KNOB, { min: 0, max: 0.3, step: 0.005 }),
        contactSection(KNOB, 'contact', PART_CONTACT),
        {
          title: 'Behavior',
          rows: [
            slider('Drag', constant('knob.dragDistance', 180), px(60, 400, 10)),
            slider('Fine drag', constant('knob.fineFactor', 0.2), { ...times(1, 0.05), step: 0.05 }),
          ],
        },
      ],
    },
    {
      title: 'Cap',
      sections: [
        {
          rows: [
            color('Color', field(KNOB, 'cap')),
            slider('Roughness', field(KNOB, 'roughness'), fine(1)),
            slider('Dome', field(KNOB, 'dome'), fine(STRENGTH_MAX)),
          ],
        },
        {
          title: 'Brushing',
          rows: [
            slider('Light', field(KNOB, 'brush.light'), fine(BRUSH_MAX)),
            slider('Dark', field(KNOB, 'brush.dark'), fine(BRUSH_MAX)),
            slider('Spread', field(KNOB, 'brush.spread'), times(BRUSH_SPREAD_MAX, BRUSH_SPREAD_MIN)),
          ],
        },
        {
          title: 'Rings',
          rows: [
            slider('Spacing', field(KNOB, 'rings.spacing'), px(0.5, 8, 0.25)),
            slider('Width', field(KNOB, 'rings.width'), px(0.25, 8, 0.25)),
            slider('Depth', field(KNOB, 'rings.depth'), px(0, 1, 0.01)),
          ],
        },
        grainSection(KNOB),
        edgesSection(KNOB),
      ],
    },
    {
      title: 'Wall',
      sections: [
        {
          rows: [
            color('Color', field(KNOB, 'wall')),
            slider('Width', property('--knob-wall'), { min: 0, max: 0.1, step: 0.002 }),
            slider('Shade', field(KNOB, 'wallShade'), fine(1)),
          ],
        },
      ],
    },
    {
      title: 'Pointer',
      sections: [
        {
          rows: [
            color('Color', field(KNOB, 'pointer.color')),
            slider('Length', field(KNOB, 'pointer.length'), { min: 0.04, max: 0.45, step: 0.005 }),
            slider('Width', field(KNOB, 'pointer.width'), { min: 0.01, max: 0.08, step: 0.002 }),
            slider('Inset', field(KNOB, 'pointer.inset'), { min: 0, max: 0.3, step: 0.005 }),
          ],
        },
      ],
    },
    {
      title: 'Scale',
      sections: [
        {
          rows: [
            slider('Gap', field(KNOB, 'scale.gap'), { min: 2, max: 24, step: 0.5 }),
            slider('Sweep', constant('knob.sweepDegrees', 270), { min: 180, max: 330, step: 5, suffix: '°' }),
          ],
        },
        { title: 'Arc', rows: [slider('Width', field(KNOB, 'scale.arcWidth'), { min: 1, max: 6, step: 0.25 })] },
        recessSection(KNOB, 'arc', 'Arc recess multipliers'),
        {
          title: 'Dots',
          rows: [
            slider('Size', field(KNOB, 'scale.dotSize'), { min: 1, max: 6, step: 0.25 }),
            slider('Printed', field(KNOB, 'scale.printed'), fine(1)),
          ],
        },
      ],
    },
    {
      title: 'Hole',
      sections: [
        { rows: [slider('Size', field(KNOB, 'holeSize'), { min: 0, max: 0.1, step: 0.002 })] },
        recessSection(KNOB, 'hole'),
      ],
    },
  ],
};

const BUTTON_TARGET: TargetSpec = {
  id: 'button',
  label: 'Button',
  selector: '.hw-Key',
  pages: [
    {
      title: 'Button',
      sections: [
        {
          title: 'Shape',
          rows: [
            pxSlider('Height', '--key-height', 20, 48),
            pxSlider('Radius', '--key-radius', 0, 24, 0.5),
            pxSlider('Round size', '--key-round-size', 24, 56),
            pxSlider('Segment gap', '--segment-gap', 0, 4, 0.25),
            pxSlider('Inner radius', '--segment-inner-radius', 0, 8, 0.5),
          ],
        },
        {
          title: 'Press',
          rows: [
            slider('Depth', field(KEY, 'press'), { min: 0, max: 6, step: 0.25 }),
            slider('Held depth', field(KEY, 'heldDepth'), fine(3, 1)),
            slider('Shade', field(KEY, 'pressedShade'), fine(0.4)),
            motion('Press motion', KEY, 'pressMotion'),
          ],
        },
        shadowSection(KEY, { min: 0, max: 10, step: 0.25 }),
        contactSection(KEY, 'contact', PART_CONTACT),
      ],
    },
    {
      title: 'Cap',
      sections: [
        {
          rows: [
            color('Color', field(KEY, 'cap')),
            color('Legend', colorProperty('--key-legend-color')),
            slider('Roughness', field(KEY, 'roughness'), fine(1)),
            slider('Dome', field(KEY, 'dome'), fine(STRENGTH_MAX)),
          ],
        },
        edgesSection(KEY),
      ],
    },
    {
      title: 'Wall',
      sections: [{ rows: [color('Color', field(KEY, 'wall')), pxSlider('Width', '--key-wall', 0, 4, 0.25)] }],
    },
    {
      title: 'Hole',
      sections: [{ rows: [pxSlider('Width', '--key-hole', 0, 5, 0.25)] }, recessSection(KEY, 'hole')],
    },
  ],
};

const SLIDER_TARGET: TargetSpec = {
  id: 'slider',
  label: 'Slider',
  selector: '.hw-Slider',
  pages: [
    {
      title: 'Slider',
      sections: [
        shadowSection(SLIDER, { min: 0, max: 12, step: 0.25 }),
        contactSection(SLIDER, 'contact', PART_CONTACT),
      ],
    },
    {
      title: 'Cap',
      sections: [
        {
          rows: [
            color('Color', field(SLIDER, 'cap')),
            color('Line', field(SLIDER, 'line')),
            slider('Roughness', field(SLIDER, 'roughness'), fine(1)),
            slider('Dome', field(SLIDER, 'dome'), fine(STRENGTH_MAX)),
            slider('Scoop', field(SLIDER, 'scoop'), fine(STRENGTH_MAX)),
            slider('Ridges', field(SLIDER, 'ridges'), fine(STRENGTH_MAX)),
          ],
        },
        {
          title: 'Shape',
          rows: [
            pair(pxCell('Length', '--slider-cap-length', 18, 64), pxCell('Width', '--slider-cap-width', 12, 44)),
            pxSlider('Radius', '--slider-cap-radius', 0, 12, 0.5),
          ],
        },
        edgesSection(SLIDER),
      ],
    },
    {
      title: 'Wall',
      sections: [{ rows: [color('Color', field(SLIDER, 'wall')), pxSlider('Width', '--slider-cap-wall', 0, 4, 0.25)] }],
    },
    {
      title: 'Slot',
      sections: [
        {
          rows: [
            pxSlider('Width', '--slider-slot-width', 2, 14, 0.5),
            slider('Strip width', field(SLIDER, 'stripWidth'), { min: 1, max: 4, step: 0.25 }),
            motion('Meter motion', SLIDER, 'meterMotion'),
          ],
        },
        recessSection(SLIDER, 'slot'),
      ],
    },
    {
      title: 'Ticks',
      sections: [
        {
          rows: [
            pxSlider('Length', '--slider-tick-length', 2, 12, 0.5),
            pxSlider('Gap', '--slider-tick-gap', 0, 12, 0.5),
            slider('Opacity', field(SLIDER, 'tickOpacity'), fine(1)),
          ],
        },
      ],
    },
  ],
};

const SELECTOR_TARGET: TargetSpec = {
  id: 'selector',
  label: 'Selector',
  selector: '.hw-Selector, .hw-SelectorDisplay, .hw-SelectorPopup',
  sections: [
    { title: 'Layout', rows: [pxSlider('Gap', '--selector-gap', 0, 16)] },
    {
      title: 'Menu',
      rows: [
        pair(
          pxCell('Radius', '--selector-popup-radius', 0, 20),
          pxCell('Item height', '--selector-item-height', 20, 40)
        ),
      ],
    },
    contactSection(SELECTOR, 'menuContact', MENU_CONTACT, 'Menu contact shadow'),
  ],
};

const METER_TARGET: TargetSpec = {
  id: 'meter',
  label: 'Meter',
  selector: '.hw-Meter, .hw-MeterWindow',
  sections: [
    {
      title: 'Light',
      rows: [
        color('Signal', field(METER, 'signal')),
        color('Peak', field(METER, 'peak')),
        slider('Unlit', field(METER, 'offOpacity'), fine(0.4)),
        motion('Release motion', METER, 'releaseMotion'),
      ],
    },
    {
      title: 'Segments',
      rows: [
        pair(
          cell('Count', constant('meter.segments', 16), { min: 6, max: 32, step: 1 }),
          cell('Peak count', constant('meter.peakSegments', 3), { min: 0, max: 8, step: 1 })
        ),
        pxSlider('Length', '--meter-segment-length', 4, 20, 0.5),
        pxSlider('Thickness', '--meter-segment-thickness', 1, 10, 0.5),
        pxSlider('Gap', '--meter-segment-gap', 0, 5, 0.25),
        pxSlider('Padding', '--meter-padding', 1, 10, 0.5),
      ],
    },
  ],
};

const SCREEN_TARGET: TargetSpec = {
  id: 'screen',
  label: 'Screen',
  selector: '.hw-Screen',
  pages: [
    {
      title: 'Glass',
      sections: [
        {
          rows: [
            color('Color', field(SCREEN, 'glass')),
            color('Lit', field(SCREEN, 'glassLit')),
            slider('Gloss', field(SCREEN, 'gloss'), fine(STRENGTH_MAX)),
            slider('Pixel grid', field(SCREEN, 'grid'), fine(1)),
          ],
        },
      ],
    },
    {
      title: 'Bezel',
      sections: [
        {
          rows: [pxSlider('Radius', '--screen-radius', 0, 24, 0.5), pxSlider('Width', '--screen-bezel', 0, 8, 0.25)],
        },
        recessSection(SCREEN, 'bezel'),
      ],
    },
    {
      title: 'Trace',
      sections: [
        {
          rows: [
            color('Ink', colorProperty('--screen-ink-color')),
            slider('Glow', property('--screen-glow'), fine(STRENGTH_MAX)),
          ],
        },
      ],
    },
  ],
};

const LAMP_TARGET: TargetSpec = {
  id: 'lamp',
  label: 'Lamp',
  selector: '.hw-Lamp',
  sections: [
    {
      title: 'Light',
      rows: [
        color('Color', field(RIG, 'lamp.color')),
        slider('Glow', field(RIG, 'lamp.glow'), fine(STRENGTH_MAX)),
        slider('Idle tint', field(RIG, 'lamp.idleTint'), fine(0.5)),
        motion('Fade motion', LAMP, 'fadeMotion'),
      ],
    },
    { title: 'Housing', rows: [color('Color', field(LAMP, 'housing'))] },
  ],
};

const LEGEND_TARGET: TargetSpec = {
  id: 'legend',
  label: 'Legend',
  selector: '.hw-Legend',
  sections: [
    {
      title: 'Type',
      rows: [
        color('Ink', colorProperty('--ink-color')),
        slider('Dim tone', property('--legend-dim'), fine(1)),
        pxSlider('Size', '--legend-size', 8, 16, 0.5),
        slider('Weight', property('--legend-weight'), { min: 300, max: 800, step: 10 }),
        slider('Tracking', property('--legend-tracking', 'em'), { min: -0.06, max: 0.12, step: 0.001, suffix: 'em' }),
      ],
    },
  ],
};

const RULE_TARGET: TargetSpec = {
  id: 'rule',
  label: 'Rule',
  selector: '.hw-Rule',
  sections: [recessSection(RULE, 'recess')],
};

const KEY_BAY_TARGET: TargetSpec = {
  id: 'keyboard-bay',
  label: 'Keyboard bay',
  selector: '.demo-KeyBay',
  sections: [
    { title: 'Shape', rows: [pxSlider('Height', '--demo-keyboard-height', 80, 260)] },
    recessSection(KEY_BAY, 'recess'),
  ],
};

export const TARGETS: readonly TargetSpec[] = [
  SCENE,
  SURFACE_TARGET,
  KNOB_TARGET,
  BUTTON_TARGET,
  SLIDER_TARGET,
  SELECTOR_TARGET,
  METER_TARGET,
  SCREEN_TARGET,
  LAMP_TARGET,
  LEGEND_TARGET,
  RULE_TARGET,
  KEY_BAY_TARGET,
];

export function targetById(id: string | null): TargetSpec {
  return TARGETS.find((target) => target.id === id) ?? SCENE;
}

function lightRows(light: 'key' | 'fill'): RowSpec[] {
  return [
    toggle('On', field(RIG, `${light}.enabled`)),
    lightDirection(RIG, light, LIGHT_INTENSITY),
    color('Color', field(RIG, `${light}.color`)),
    slider('Height', field(RIG, `${light}.elevation`), ELEVATION),
    slider('Size', field(RIG, `${light}.size`), LIGHT_SIZE),
    slider('Distance', field(RIG, `${light}.distance`), DISTANCE),
    slider('Falloff', field(RIG, `${light}.falloff`), FALLOFF),
  ];
}

function shadowSection(id: string, reach: NumberFormat): SectionSpec {
  return {
    title: 'Shadow',
    rows: [
      slider('Strength', field(id, 'shadow.strength'), times(MULTIPLIER_MAX)),
      slider('Reach', field(id, 'shadow.reach'), reach),
      slider('Penumbra', field(id, 'shadow.penumbra'), times(MULTIPLIER_MAX)),
    ],
  };
}

function contactSection(id: string, contact: string, size: NumberFormat, title = 'Contact shadow'): SectionSpec {
  return {
    title,
    rows: [
      color('Color', field(id, `${contact}.color`)),
      slider('Distance', field(id, `${contact}.distance`), size),
      slider('Blur', field(id, `${contact}.blur`), size),
    ],
  };
}

function grainSection(id: string): SectionSpec {
  return {
    title: 'Grain',
    rows: [
      slider('Size', field(id, 'grain.size'), GRAIN_SIZE),
      slider('Relief', field(id, 'grain.relief'), GRAIN_RELIEF),
      slider('Tone', field(id, 'grain.tone'), TEXTURE_TONE),
    ],
  };
}

function edgesSection(id: string): SectionSpec {
  return {
    title: 'Edges',
    rows: [
      slider('Bevel', field(id, 'bevel'), BEVEL),
      slider('Highlight', field(id, 'edge.highlight'), times(STRENGTH_MAX)),
      slider('Shadow', field(id, 'edge.shadow'), times(STRENGTH_MAX)),
    ],
  };
}

function recessSection(id: string, response: string, title = 'Recess multipliers'): SectionSpec {
  return {
    title,
    rows: [
      slider('Depth', field(id, `${response}.depth`), times(MULTIPLIER_MAX)),
      slider('Highlight', field(id, `${response}.highlight`), times(MULTIPLIER_MAX)),
      slider('Shadow', field(id, `${response}.shadow`), times(MULTIPLIER_MAX)),
      slider('Softness', field(id, `${response}.softness`), times(MULTIPLIER_MAX)),
    ],
  };
}
