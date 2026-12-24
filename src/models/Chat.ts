import mongoose,{Schema} from "mongoose";
const schema=new Schema({matchId:{type:String,required:true,index:true},userId:{type:Schema.Types.ObjectId,ref:"User",required:true},userName:{type:String,required:true},text:{type:String,required:true,maxlength:500},moderation:{type:String,enum:["approved"],default:"approved"}},{timestamps:true});
schema.index({matchId:1,createdAt:-1});
export const Chat=mongoose.model("Chat",schema);
