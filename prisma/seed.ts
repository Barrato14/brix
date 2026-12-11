import { DiscoveryStatus, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const discoveries = [
  {
    slug: "designing-for-a-calmer-internet",
    title: "Designing for a calmer internet",
    description: "Digital spaces that value clarity, focus, and intentional interaction.",
    category: "Design",
  },
  {
    slug: "small-tools-meaningful-work",
    title: "Small tools, meaningful work",
    description: "Why lightweight tools can make room for deeper thinking and creative flow.",
    category: "Technology",
  },
  {
    slug: "the-art-of-noticing",
    title: "The art of noticing",
    description: "A practice of paying attention to ordinary details that make life interesting.",
    category: "Culture",
  },
  {
    slug: "a-field-guide-to-slow-discovery",
    title: "A field guide to slow discovery",
    description: "Follow curiosity outdoors and see familiar places with fresh eyes.",
    category: "Nature",
  },
  {
    slug: "what-makes-an-idea-last",
    title: "What makes an idea last?",
    description: "Explore the difference between a passing thought and an idea worth developing.",
    category: "Ideas",
  },
  {
    slug: "build-a-personal-knowledge-garden",
    title: "Build a personal knowledge garden",
    description: "Collect fragments, connect themes, and let your understanding grow.",
    category: "Technology",
  },
];

async function main() {
  for (const item of discoveries) {
    await prisma.discovery.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        description: item.description,
        category: item.category,
        status: DiscoveryStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      create: {
        ...item,
        status: DiscoveryStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });
  }
  console.info(`Seeded ${discoveries.length} Nexora discovery records.`);
}

main()
  .catch((error: unknown) => {
    console.error("Nexora seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
