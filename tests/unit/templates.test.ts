import { describe, expect, it } from "vitest";
import { renderTemplate, splitName, varsForLead } from "@/lib/templates";

describe("splitName", () => {
  it("splits a two-part name", () => {
    expect(splitName("Ada Lovelace")).toEqual({ first_name: "Ada", last_name: "Lovelace" });
  });

  it("keeps compound surnames together", () => {
    expect(splitName("Ada van der Berg").last_name).toBe("van der Berg");
  });

  it("handles a single name", () => {
    expect(splitName("Prince")).toEqual({ first_name: "Prince", last_name: "" });
  });

  it("handles null", () => {
    expect(splitName(null)).toEqual({ first_name: "", last_name: "" });
  });
});

describe("renderTemplate", () => {
  const vars = { first_name: "Ada", company: "Analytical", sender_name: "Grace" };

  it("substitutes known variables", () => {
    expect(renderTemplate("Hi {{first_name}} at {{company}}", vars)).toBe("Hi Ada at Analytical");
  });

  it("tolerates whitespace inside the braces", () => {
    expect(renderTemplate("Hi {{ first_name }}", vars)).toBe("Hi Ada");
  });

  it("falls back rather than leaking a raw placeholder", () => {
    expect(renderTemplate("Hi {{first_name}}", {})).toBe("Hi there");
    expect(renderTemplate("at {{company}}", {})).toBe("at your team");
  });

  it("treats an empty value as missing", () => {
    expect(renderTemplate("Hi {{first_name}}", { first_name: "  " })).toBe("Hi there");
  });

  it("drops unknown variables entirely", () => {
    expect(renderTemplate("Hi {{nonsense}}!", vars)).toBe("Hi !");
  });

  it("substitutes every occurrence", () => {
    expect(renderTemplate("{{first_name}} {{first_name}}", vars)).toBe("Ada Ada");
  });

  it("accepts caller-supplied fallbacks", () => {
    expect(renderTemplate("Hi {{first_name}}", {}, { first_name: "friend" })).toBe("Hi friend");
  });
});

describe("varsForLead", () => {
  it("derives first and last names from the lead", () => {
    const vars = varsForLead(
      { full_name: "Ada Lovelace", company: "Analytical", job_title: "CTO", email: "ada@x.io" },
      "Grace",
    );
    expect(vars.first_name).toBe("Ada");
    expect(vars.last_name).toBe("Lovelace");
    expect(vars.sender_name).toBe("Grace");
  });
});
