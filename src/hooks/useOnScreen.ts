import { RefObject, useEffect, useState } from 'react';

/**
 * Observes whether `ref.current` intersects the viewport.
 *
 * Re-binds when the DOM node behind the ref is swapped (e.g. a list unmounts its
 * sentinel during a loading skeleton and mounts a new one afterward). Without that,
 * IntersectionObserver keeps watching a detached node and infinite scroll stalls.
 */
const useOnScreen = <T extends HTMLElement>(ref: RefObject<T | null>, rootMargin = '0px') => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let observer: IntersectionObserver | null = null;
    let observed: Element | null = null;
    let isCancelled = false;

    const attach = (element: Element) => {
      observer?.disconnect();
      observed = element;
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!isCancelled) {
            setIsVisible(entry.isIntersecting);
          }
        },
        { rootMargin },
      );
      observer.observe(element);
    };

    const sync = () => {
      const element = ref.current;
      if (element == null) {
        if (observed != null) {
          observer?.disconnect();
          observed = null;
          if (!isCancelled) setIsVisible(false);
        }
        return;
      }
      if (element !== observed) {
        attach(element);
      }
    };

    sync();
    // Cheap pointer compare — only re-attaches when the node behind the ref changes.
    const timer = setInterval(sync, 250);

    return () => {
      isCancelled = true;
      clearInterval(timer);
      observer?.disconnect();
    };
  }, [ref, rootMargin]);

  return isVisible;
};

export default useOnScreen;
