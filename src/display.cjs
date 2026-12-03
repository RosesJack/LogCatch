function normalizeDisplay(data={}){
 const ratio=value=>typeof value==='number'&&Number.isFinite(value)?Math.max(.15,Math.min(.85,value)):.5;
 return {layout:['split','stacked','all','hit'].includes(data?.layout)?data.layout:'split',wrap:data?.wrap!==false,splitRatio:ratio(data?.splitRatio),stackedRatio:ratio(data?.stackedRatio)};
}
module.exports={normalizeDisplay};
