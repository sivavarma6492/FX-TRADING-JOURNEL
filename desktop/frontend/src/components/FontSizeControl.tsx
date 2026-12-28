import {useSyncExternalStore} from "react";
import {FONT_SIZE_MIN,FONT_SIZE_MAX,FONT_SIZE_STEP,themeStore} from "../store/themeStore";

/** Device-local text scaling, independent of theme. */
export default function FontSizeControl(){
  const a=useSyncExternalStore(themeStore.subscribe,themeStore.get);
  return <div className="font-size-control">
    <label className="studio-slider"><span>Text size</span><strong aria-live="polite">{a.fontSize}%</strong>
    <input aria-label="Text size" type="range" min={FONT_SIZE_MIN} max={FONT_SIZE_MAX} step={FONT_SIZE_STEP} value={a.fontSize} onChange={e=>themeStore.setFontSize(Number(e.target.value))}/></label>
    <div className="font-size-steps">
      <button type="button" aria-label="Decrease font size" title="Smaller text" disabled={a.fontSize<=FONT_SIZE_MIN} onClick={()=>themeStore.setFontSize(a.fontSize-FONT_SIZE_STEP)}>A−</button>
      <button type="button" aria-label="Reset font size" title="Reset to 100%" onClick={()=>themeStore.setFontSize(100)}>100%</button>
      <button type="button" aria-label="Increase font size" title="Larger text" disabled={a.fontSize>=FONT_SIZE_MAX} onClick={()=>themeStore.setFontSize(a.fontSize+FONT_SIZE_STEP)}>A+</button>
    </div>
  </div>;
}
