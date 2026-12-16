export function alertType(state) {
  switch (state) {
    case "review":
    case "blocked":
      return "attention";
    case "done":
    case "reported":
      return "result";
    default:
      return "";
  }
}
