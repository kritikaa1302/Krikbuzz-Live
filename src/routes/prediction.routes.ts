import {Router} from "express";import {z} from "zod";import {authenticate} from "../middleware/auth";import type {AuthRequest} from "../types";import {Match} from "../models/Match";import {Prediction} from "../models/Prediction";import {nextPredictableOver} from "../services/prediction.service";
const router=Router();
router.post("/:id/predictions",authenticate,async(req:AuthRequest,res,next)=>{
 try{const p=z.object({innings:z.number().int().min(1),over:z.number().int().min(0),bucket:z.enum(["0-5","6-10","11+"])}).safeParse(req.body);if(!p.success)return res.status(400).json({message:"Invalid prediction",errors:p.error.flatten()});
 const matchId = String(req.params.id);
 const match=await Match.findOne({matchId}).lean();if(!match)return res.status(404).json({message:"Match not found"});
 const target = await nextPredictableOver(matchId, p.data.innings);
 if (p.data.over !== target) {
   return res.status(409).json({ message: `Predictions are currently open for over ${target + 1}` });
 }
 const prediction = await Prediction.create({
   matchId,
   userId: req.user!.id,
   userName: req.user!.name,
   ...p.data
 });
 return res.status(201).json({ prediction });
 }catch(e:any){if(e.code===11000)return res.status(409).json({message:"You have already predicted for this over"});if(String(e.message).includes("Predictions"))return res.status(409).json({message:e.message});next(e);}
});
router.get("/:id/leaderboard",async(req,res,next)=>{try{
 const matchId = String(req.params.id);
 if(!await Match.exists({matchId}))return res.status(404).json({message:"Match not found"});
 const rows=await Prediction.aggregate([{$match:{matchId}},{$group:{_id:"$userId",name:{$last:"$userName"},points:{$sum:"$points"},predictions:{$sum:1},scored:{$sum:{$cond:["$scored",1,0]}}}},{$sort:{points:-1,scored:-1}},{$limit:100}]);
 res.json({leaderboard:rows.map((x,i)=>({rank:i+1,userId:x._id,name:x.name,points:x.points,predictions:x.predictions,scoredPredictions:x.scored}))});
 }catch(e){next(e);}});
export default router;
