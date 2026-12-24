import {Ball} from "../models/Ball";
import {Match} from "../models/Match";
import {Prediction} from "../models/Prediction";
import {broadcastEvent} from "./websocket.service";
export type Bucket="0-5"|"6-10"|"11+";
export function bucketForRuns(n:number):Bucket{return n<=5?"0-5":n<=10?"6-10":"11+";}
export async function nextPredictableOver(matchId:string,innings:number){
 const match=await Match.findOne({matchId}).lean(); if(!match) throw Error("Match not found");
 if(match.innings!==innings) throw Error("Predictions are only open for the current innings");
 const latest=await Ball.findOne({matchId,innings}).sort({seq:-1}).select({over:1}).lean();
 return latest?latest.over+1:0;
}
export async function scoreCompletedOver(matchId:string,innings:number,over:number){
 const balls=await Ball.find({matchId,innings,over}).sort({seq:1}).lean(); if(!balls.length)return;
 const last=balls[balls.length-1]; if(!last.legalDelivery || Number(last.legalBalls)%6!==0)return;
 const actualRuns=balls.reduce((s,b)=>s+Number(b.runs||0),0), actual=bucketForRuns(actualRuns);
 const order:Bucket[]=["0-5","6-10","11+"];
 const predictions=await Prediction.find({matchId,innings,over,scored:false});
 for(const p of predictions){const distance=Math.abs(order.indexOf(p.bucket as Bucket)-order.indexOf(actual));p.points=distance===0?10:distance===1?3:0;p.actualRuns=actualRuns;p.scored=true;await p.save();}
 if(predictions.length)broadcastEvent(matchId,{type:"prediction_scored",innings,over,actualRuns,actualBucket:actual});
}
