import {Router} from "express";import {z} from "zod";import {Match} from "../models/Match";import {answerMatchQuestion} from "../services/ai.service";
const router=Router();
router.post("/:id/ask",async(req,res,next)=>{try{const p=z.object({question:z.string().trim().min(3).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({message:"Question must contain 3–500 characters"});if(!await Match.exists({matchId:req.params.id}))return res.status(404).json({message:"Match not found"});const answer=await answerMatchQuestion(req.params.id,p.data.question);res.json({answer});}catch(e){next(e);}});
export default router;
