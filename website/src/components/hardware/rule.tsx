'use client';

import { Separator } from '@base-ui/react/separator';
import { classNames } from './class-names';
import { useCanvasPart } from './canvas/use-canvas-part';
import './surface.css';
import './rule.css';

const RULE_PART = { kind: 'rule' } as const;

type RuleProps = {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
};

function Rule({ orientation = 'horizontal', className }: RuleProps) {
  const { root } = useCanvasPart(RULE_PART);
  return <Separator ref={root} orientation={orientation} className={classNames('hw-Rule', className)} />;
}

export { Rule };
