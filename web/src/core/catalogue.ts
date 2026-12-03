"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

export type CatalogueItem = components["schemas"]["CatalogueItemOut"];
export type Facets = components["schemas"]["FacetsOut"];

/** Boards, classes and subjects: the catalogue filters and the sign-up form use the same list. */
export function useFacets() {
  return useQuery({
    queryKey: ["catalogue", "facets"],
    queryFn: async () => unwrap(await api.GET("/api/v1/catalogue/facets")),
    staleTime: 60 * 60 * 1000, // boards and classes hardly ever change
  });
}

export type CatalogueFilters = { class_number?: number; board?: string; subject?: string };

export const CATALOGUE_PAGE_SIZE = 12;

/**
 * Published courses matching the filters, a page at a time. Courses only: programmes have no page in the web app yet
 * (D51). The server decides what matches (courses for every class or board always do).
 */
export function useCatalogue(filters: CatalogueFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["catalogue", "items", filters],
    enabled,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/api/v1/catalogue/items", {
          params: { query: { type: "course", ...filters, page: pageParam, page_size: CATALOGUE_PAGE_SIZE } },
        }),
      ),
    getNextPageParam: (last) => (last.page * last.page_size < last.total ? last.page + 1 : undefined),
  });
}

/** "mathematics" → "Mathematics", from the facets; the slug itself if the facets haven't loaded. */
export function subjectName(facets: Facets | undefined, slug: string | null | undefined): string | null {
  if (!slug) return null;
  for (const discipline of facets?.disciplines ?? []) {
    const subject = discipline.subjects.find((s) => s.slug === slug);
    if (subject) return subject.name;
  }
  return slug;
}
