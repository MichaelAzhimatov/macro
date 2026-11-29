// 6.7 my-foods — "Scan or type a barcode": the camera (where the browser can) or the typed number; the result opens a form to check, never saves
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Food } from '../../0-core/0.1-data-model';
import type { UsdaClient } from '../../4-food-data/4.1-usda/4.1.2-client';
import { lookupOff, type OffResult } from '../../4-food-data/4.2-open-food-facts';
import { canScan, lookupBarcode, startScan } from '../../4-food-data/4.3-barcode';
import { Button, Card, Flag, Heading, TextBox, Viewfinder } from '../6.0-design';
import { resolveFound } from './form-off';
import type { UsdaDraft } from './form-logic';

interface Props { foods: Food[]; usda: Pick<UsdaClient, 'byBarcode'>; onEdit: (f: Food) => void; onDraft: (d: UsdaDraft) => void; off?: (code: string) => Promise<OffResult> }

export function BarcodeLookup({ foods, usda, onEdit, onDraft, off = (c) => lookupOff(c) }: Props) {
  const video = useRef<HTMLVideoElement | null>(null);
  const stopCamera = useRef<(() => void) | null>(null);
  const [scanning, setScanning] = useState(false);
  const [msg, setMsg] = useState('');
  const close = () => { stopCamera.current?.(); stopCamera.current = null; setScanning(false); };
  useEffect(() => close, []);   // leaving the screen (or this card) always turns the camera off
  const find = async (raw: string) => {
    close(); setMsg('Looking…');
    const r = resolveFound(await lookupBarcode(raw, { myFoods: foods, usda, off }));
    setMsg('');
    if ('edit' in r) onEdit(r.edit); else if ('draft' in r) onDraft(r.draft); else setMsg(r.message);
  };
  const scan = async () => {
    setMsg(''); setScanning(true);
    await new Promise((r) => setTimeout(r, 0));   // let the camera view mount
    const s = await startScan(video.current ?? { srcObject: null }, (code) => void find(code));
    if (s.ok) stopCamera.current = s.stop; else { setScanning(false); setMsg(s.message); }
  };
  return (
    <Card>
      <Heading>Scan or type a barcode</Heading>
      <TextBox placeholder="barcode number" onSubmit={(t) => { void find(t); }} />
      {canScan() && !scanning && <Button ghost onTap={() => void scan()}>Scan with the camera</Button>}
      {scanning && <Viewfinder videoRef={video} />}
      {scanning && <Button ghost onTap={close}>Close the camera</Button>}
      {msg && <Flag>{msg}</Flag>}
    </Card>
  );
}
