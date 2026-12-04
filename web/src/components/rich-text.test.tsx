import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RichText } from "./rich-text";

describe("RichText", () => {
  it("renders bold and italic", () => {
    const { container } = render(<RichText text="A **dataset** has *features*." />);
    expect(container.querySelector("strong")).toHaveTextContent("dataset");
    expect(container.querySelector("em")).toHaveTextContent("features");
  });

  it("splits paragraphs on blank lines", () => {
    const { container } = render(<RichText text={"One.\n\nTwo."} />);
    expect(container.querySelectorAll("p")).toHaveLength(2);
  });

  it("shows HTML in content as text, never as markup", () => {
    const { container } = render(<RichText text={'<img src=x onerror="alert(1)"> hi'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText(/onerror/)).toBeInTheDocument();
  });

  it("leaves a lone asterisk alone", () => {
    render(<RichText text="2 * 3 = 6" />);
    expect(screen.getByText("2 * 3 = 6")).toBeInTheDocument();
  });

  it("turns AI maths marks into plain text a student can read", () => {
    render(<RichText text={"Half a kilo is $1/2$, and $\\frac{3}{4} \\times 2$ is $3/2$. A pen costs ₹5."} />);
    expect(screen.getByText("Half a kilo is 1/2, and 3/4 × 2 is 3/2. A pen costs ₹5.")).toBeInTheDocument();
  });
});
