"use client";

import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "./api";
import type { components } from "./api-schema";

export type CourseProgress = components["schemas"]["CourseProgressOut"];
export type Today = components["schemas"]["TodayOut"];
export type CourseDetail = components["schemas"]["CourseOut"];
export type LessonCard = components["schemas"]["LessonCardOut"];

/** The student's courses with progress. Only for a student with parental consent (the API answers 403 otherwise). */
export function useMyCourses(enabled: boolean) {
  return useQuery({
    queryKey: ["student", "courses"],
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/student/courses")).courses,
  });
}

/** Today's plan: next lesson, one skill to review, streak. Same access rule as useMyCourses. */
export function useToday(enabled: boolean) {
  return useQuery({
    queryKey: ["student", "today"],
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/student/today")),
  });
}

/** A public course page. For a student with consent it also carries enrolled, access and finished per lesson. */
export function useCourse(slug: string) {
  return useQuery({
    queryKey: ["course", slug],
    queryFn: async () => unwrap(await api.GET("/api/v1/courses/{slug}", { params: { path: { slug } } })),
    enabled: slug !== "", // the lesson page knows its course only once the lesson has loaded
  });
}
