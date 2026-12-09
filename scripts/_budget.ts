import "dotenv/config";
import { prisma } from "../src/lib/prisma";
async function main(){
  const p = await prisma.aiProvider.findFirst({where:{isActive:true}, select:{id:true,label:true,model:true,budgetUsd:true,spentUsd:true}});
  console.log("BEFORE", p);
  if(p){ const u = await prisma.aiProvider.update({where:{id:p.id}, data:{budgetUsd:40}, select:{label:true,budgetUsd:true,spentUsd:true}}); console.log("AFTER", u); }
}
main().finally(()=>prisma.$disconnect());
