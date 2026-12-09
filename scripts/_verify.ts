import "dotenv/config";
import { prisma } from "../src/lib/prisma";
const SLUGS = ["nasional","ekonomi","internasional","teknologi","bisnis","olahraga","hiburan","gaya-hidup","viral"];
async function main(){
  console.log("=== PER KATEGORI ===");
  let allOk=true;
  for(const slug of SLUGS){
    const cat = await prisma.category.findUnique({where:{slug}, select:{id:true,name:true}});
    if(!cat){console.log(slug,"TIDAK ADA"); allOk=false; continue;}
    const [pub,draft] = await Promise.all([
      prisma.article.count({where:{categoryId:cat.id,status:"PUBLISHED",deletedAt:null}}),
      prisma.article.count({where:{categoryId:cat.id,status:"DRAFT",deletedAt:null}}),
    ]);
    const ok = pub>=50; if(!ok) allOk=false;
    console.log(`${slug.padEnd(15)} published=${String(pub).padStart(3)} draft=${String(draft).padStart(3)} ${ok?"OK ≥50":"KURANG"}`);
  }
  const [totalPub,totalDraft,noCoverAi,shortPub] = await Promise.all([
    prisma.article.count({where:{status:"PUBLISHED",deletedAt:null}}),
    prisma.article.count({where:{status:"DRAFT",deletedAt:null}}),
    prisma.article.count({where:{aiAssisted:true,status:{in:["DRAFT","PUBLISHED"]},coverId:null,deletedAt:null}}),
    prisma.article.count({where:{status:"PUBLISHED",deletedAt:null,contentText:{lt:""}}}),
  ]);
  console.log(`TOTAL published=${totalPub} draft=${totalDraft} aiTanpaCover=${noCoverAi}`);
  const published = await prisma.article.findMany({where:{status:"PUBLISHED",aiAssisted:true,deletedAt:null}, select:{contentText:true,sources:{select:{outletName:true}}}, take:2000});
  const single = published.filter(a=>new Set(a.sources.map(s=>s.outletName.toLowerCase())).size<2).length;
  const short = published.filter(a=>a.contentText.trim().length<200).length;
  console.log(`AI published dicek=${published.length} singleSource=${single} konten<200char=${short}`);
  console.log(allOk ? "SEMUA KATEGORI ≥50 PUBLISHED" : "BELUM SEMUA ≥50");
  const p = await prisma.aiProvider.findFirst({where:{isActive:true}, select:{label:true,model:true,budgetUsd:true,spentUsd:true}});
  console.log("AI:",p);
}
main().finally(()=>prisma.$disconnect());
