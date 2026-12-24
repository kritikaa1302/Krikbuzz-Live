import mongoose,{Schema} from "mongoose";
const schema=new Schema({matchId:{type:String,required:true,index:true},userId:{type:Schema.Types.ObjectId,ref:"User",required:true},userName:{type:String,required:true},innings:{type:Number,required:true},over:{type:Number,required:true},bucket:{type:String,enum:["0-5","6-10","11+"],required:true},points:{type:Number,default:0},scored:{type:Boolean,default:false},actualRuns:{type:Number,default:null}},{timestamps:true});
schema.index({matchId:1,userId:1,innings:1,over:1},{unique:true});
export const Prediction=mongoose.model("Prediction",schema);
