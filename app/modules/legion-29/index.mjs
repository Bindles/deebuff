export function elapsedLabel(ms){
    if(typeof ms!=="number"||!Number.isFinite(ms)||ms<0)return"";
    let s=Math.floor(ms/1000);
    if(s<60)return s+"s";
    let m=Math.floor(s/60);
    let rem=s%60;
    return m+"m "+rem+"s";
}
