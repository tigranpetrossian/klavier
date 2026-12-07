import { layoutKeys } from 'klavier';
import { Klavier } from '@/components/klavier.tsx';
import { Backdrop } from '@/components/hardware/backdrop';
import { KitScene } from '@/components/hardware/canvas/kit-scene';
import { KeyBay } from '@/components/hardware/key-bay';
import { Surface } from '@/components/hardware/surface';
import './home-page.css';

const KEYBOARD_RANGE = [21, 108] as const;
const KEYBOARD_MAX_HEIGHT = 180;

export default function HomePage() {
  const keyboard = layoutKeys({ height: KEYBOARD_MAX_HEIGHT, range: KEYBOARD_RANGE });

  return (
    <KitScene className="home-Scene">
      <Backdrop />
      <Surface className="home-Surface" style={{ '--keyboard-width': `${keyboard.width}px` }}>
        <div className="home-Control-Strip" />
        <div className="home-Keyboard-Controls" />
        <KeyBay className="home-KeyBay">
          <Klavier style={{ maxHeight: KEYBOARD_MAX_HEIGHT }} range={KEYBOARD_RANGE} />
        </KeyBay>
      </Surface>
      <div className="home-Options" />
    </KitScene>
  );
}
