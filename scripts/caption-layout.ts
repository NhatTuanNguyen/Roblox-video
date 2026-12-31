// Apply the TikTok presentation only after verified audio timing is finalized.
// All events, timestamps, phrasing and highlight tags remain byte-identical.
export function tiktokCaptionLayout(ass:string):string {
  return ass.split("\n").map(line=>{
    if(!line.startsWith("Style: Main,"))return line;
    const fields=line.split(",");
    if(fields.length!==23)throw Error("Unexpected Main ASS caption style");
    fields[2]="64";fields[19]="216";fields[20]="216";fields[21]="480";
    return fields.join(",");
  }).join("\n");
}
