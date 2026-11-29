const {RE2JS}=require('re2js');const patterns=new Map();
function pattern(text,sensitive){const key=+sensitive+':'+text;if(!patterns.has(key)){if(patterns.size>100)patterns.clear();try{patterns.set(key,RE2JS.compile(text,sensitive?0:RE2JS.CASE_INSENSITIVE));}catch(e){throw Error('正则表达式无效：'+e.message);}}return patterns.get(key);}
const levels=['V','D','I','W','E','F'];
function queryOptions(data={}){return {regex:!!data.regex,level:levels.includes(data.level)?data.level:''};}
function logLevel(text){const m=text.match(/^(?:(?:\d{4}-)?\d{2}-\d{2}\s+)?\d{2}:\d{2}:\d{2}(?:\.\d+)?\s+\d+\s+(?:\d+\s+)?([VDIWEF])\s/)||text.match(/^\s*([VDIWEF])\//)||text.match(/^(?:(?:\d{4}-\d{2}-\d{2}[T ])?\d{2}:\d{2}:\d{2}[^ ]*\s+)?\[?(VERBOSE|DEBUG|INFO|WARN(?:ING)?|ERROR|FATAL|[VDIWEF])\]?(?:\s|:)/i);return m?m[1][0].toUpperCase():'';}
function validateQuery(rules,sensitive,options){if(options.regex)for(const rule of rules)pattern(rule.text,sensitive);}
function ranges(text,rules,sensitive,max=1000){const out=[];for(let i=0;i<rules.length;i++){const matcher=pattern(rules[i].text,sensitive).matcher(text);while(matcher.find()){const start=matcher.start(),end=matcher.end();if(end>start)out.push({start,end,color:rules[i].color});if(out.length>=max)break;}if(out.length>=max)break;}out.sort((a,b)=>a.start-b.start||b.end-a.end);let end=0;return out.filter(r=>{if(r.start<end)return false;end=r.end;return true;});}
module.exports={pattern,queryOptions,logLevel,validateQuery,ranges,levels};
