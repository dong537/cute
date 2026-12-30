import articleData from './knowledge-articles.json';

export const knowledgeArticles = articleData;
export type KnowledgeArticle = (typeof knowledgeArticles)[number];

export function findKnowledgeArticle(id: string) {
  return knowledgeArticles.find(article => article.id === id);
}

export function knowledgeArticlePath(id: string) {
  return `/learn/${encodeURIComponent(id)}`;
}

export function knowledgeArticleDescription(article: KnowledgeArticle) {
  return article.paragraphs[0]
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function knowledgeArticleReferences(article: Pick<KnowledgeArticle, 'paragraphs'>) {
  const sourceLine = /^\[(\d+)\]\s+(.+?)\s+(https:\/\/\S+)$/;
  return article.paragraphs
    .join('\n')
    .split(/\r?\n/)
    .flatMap(line => {
      const match = line.trim().match(sourceLine);
      return match ? [{ number: match[1], title: match[2], url: match[3] }] : [];
    });
}

export function relatedKnowledgeArticles(article: Pick<KnowledgeArticle, 'id' | 'category'>) {
  return knowledgeArticles
    .filter(candidate => candidate.category === article.category && candidate.id !== article.id)
    .slice(0, 4)
    .map(candidate => ({
      id: candidate.id,
      title: candidate.title,
      tag: candidate.tag,
      date: candidate.date,
      category: candidate.category,
      paragraphs: [],
      href: knowledgeArticlePath(candidate.id),
    }));
}
