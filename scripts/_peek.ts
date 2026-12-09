import "dotenv/config";
import { prisma } from "../src/lib/prisma";
async function main(){
  const slug = process.argv[2];
  const a = slug ? await prisma.article.findUnique({where:{slug}, include:{sources:true, category:true}}) : await prisma.article.findFirst({where:{aiAssisted:true}, orderBy:{createdAt:"desc"}, include:{sources:true, category:true}});
  if(!a){console.log("NOT FOUND");return;}
  console.log("TITLE:",a.title); console.log("CAT:",a.category.slug,"STATUS:",a.status,"MODEL:",a.aiModel,"VERIF:",a.verificationStatus);
  console.log("SOURCES:",a.sources.map(s=>`${s.outletName} | ${s.title} | ${s.url}`));
  console.log("WORDS:",a.contentText.split(/\s+/).length);
  console.log("---CONTENT---\n", a.content.slice(0,3500));
}
main().finally(()=>prisma.$disconnect());
