import { render, screen } from "@testing-library/react";
import App from "./App";

beforeAll(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
});

test("shows the student chat without logging in", () => {
  render(<App />);
  expect(screen.getByPlaceholderText("Type your question...")).toBeInTheDocument();
  expect(screen.getByText("🔐 Faculty Login")).toBeInTheDocument();
});
