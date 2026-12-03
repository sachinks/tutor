import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CatalogueItem } from "@/core/catalogue";

import { CatalogueCard } from "./catalogue-card";

const item: CatalogueItem = {
  type: "course",
  id: "c1",
  slug: "science-class-8",
  title: "Science · Class 8",
  summary: "Force and friction.",
  subject: "science",
  class_number: 8,
  path_stage: 1,
  track: "foundation",
  price_paise: 99900,
};

describe("CatalogueCard", () => {
  it("links to the course and shows class, subject and price", () => {
    render(<CatalogueCard item={item} subject="Science" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/courses/science-class-8");
    expect(screen.getByText("Class 8 · Science")).toBeInTheDocument();
    expect(screen.getByText("₹999")).toBeInTheDocument();
  });

  it("says 'All classes' for a course without a class, and no price badge when free", () => {
    render(<CatalogueCard item={{ ...item, class_number: null, price_paise: 0 }} subject={null} />);
    expect(screen.getByText("All classes")).toBeInTheDocument();
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
  });
});
