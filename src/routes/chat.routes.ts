import {Router} from "express";import {z} from "zod";import {authenticate} from "../middleware/auth";import type {AuthRequest} from "../types";import {Chat} from "../models/Chat";import {Match} from "../models/Match";import {moderateChatMessage} from "../services/ai.service";import {broadcastEvent} from "../services/websocket.service";
const router=Router(),sent=new Map<string,number[]>();
function allowedRate(id:string){const now=Date.now(),recent=(sent.get(id)||[]).filter(t=>now-t<10000);if(recent.length>=5){sent.set(id,recent);return false;}recent.push(now);sent.set(id,recent);return true;}
router.post("/:id/chat",authenticate,async(req:AuthRequest,res,next)=>{try{
 const p=z.object({text:z.string().trim().min(1).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({message:"Message must contain 1–500 characters"});
 if(!await Match.exists({matchId:req.params.id}))return res.status(404).json({message:"Match not found"});
 if(!allowedRate(req.user!.id))return res.status(429).json({message:"Maximum 5 messages per 10 seconds"});
 let moderation;try{moderation=await moderateChatMessage(p.data.text);}catch(e){console.error(e);return res.status(503).json({message:"Chat moderation temporarily unavailable"});}
 if(!moderation.allowed)return res.status(422).json({message:"Message blocked by chat moderation"});
 const doc=await Chat.create({matchId:req.params.id,userId:req.user!.id,userName:req.user!.name,text:p.data.text});
 const message={id:doc.id,matchId:doc.matchId,userId:req.user!.id,userName:doc.userName,text:doc.text,createdAt:doc.createdAt};
broadcastEvent(String(req.params.id), { type: "chat", message }); }catch(e){next(e);}});
router.get("/:id/chat",async(req,res,next)=>{try{if(!await Match.exists({matchId:req.params.id}))return res.status(404).json({message:"Match not found"});const messages=await Chat.find({matchId:req.params.id}).sort({createdAt:-1}).limit(50).lean();res.json({messages:messages.reverse()});}catch(e){next(e);}});
export default router;
