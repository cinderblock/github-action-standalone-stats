/// <reference lib="dom" />
import { use, useEffect } from 'react';
import { getIndex } from './data.js';

/** The tab title: the page's own title first, then the repo, so tabs and
 *  history entries tell pages apart. No title means the overview. */
export function usePageTitle(title?: string) {
  const { repo } = use(getIndex());
  useEffect(() => {
    document.title = title ? `${title} · ${repo}` : `${repo} · stats`;
  }, [title, repo]);
}
