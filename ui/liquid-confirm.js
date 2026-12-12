// Keep destructive confirmation in the app's glass layer, but do not
// infer approval from press effects, navigation, Escape or a cancelled route.
export function confirmAction(ctx, description, {write=false}={}) {
  const box=document.querySelector("#glassConfirm");
  if(!box||box.open||ctx.signal?.aborted||ctx.isCurrent?.()===false)return Promise.resolve(false);
  const t=ctx.t;
  box.querySelector("#glass-confirm-title").textContent=write?t("确认写入","Confirm write"):t("请确认","Confirm");
  box.querySelector("#glass-confirm-body").textContent=description;
  box.querySelector('button[value="no"]').textContent=t("取消","Cancel");
  box.querySelector('button[value="yes"]').textContent=write?t("继续写入","Continue writing"):t("确认","Confirm");
  box.returnValue="no";
  return new Promise(resolve=>{
    const abort=()=>{if(box.open)box.close("no")};
    box.addEventListener("close",()=>{
      ctx.signal?.removeEventListener("abort",abort);
      resolve(box.returnValue==="yes"&&!ctx.signal?.aborted&&ctx.isCurrent?.()!==false);
    },{once:true});
    ctx.signal?.addEventListener("abort",abort,{once:true});
    box.showModal();
  });
}
