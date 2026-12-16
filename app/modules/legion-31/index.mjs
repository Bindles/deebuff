export function windowLeft(ms){
if(!Number.isFinite(ms)||ms<=0)return"Closed";
let total=Math.ceil(ms/60000);
if(total<60)return total+"m";
return Math.floor(total/60)+"h "+(total%60)+"m";
}
