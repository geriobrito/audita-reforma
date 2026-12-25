interface Issue {
  readonly number: number;
  readonly title: string;
  body: string;
  readonly author: { readonly login: string };
  open: boolean;
  readonly comments: string[];
}

/** GitHub simulado: guarda as issues em memória e registra cada escrita. */
export function fakeGithub(initial: readonly Partial<Issue>[] = []) {
  const issues: Issue[] = initial.map((issue, index) => ({
    number: index + 1,
    title: "",
    body: "",
    author: { login: "app/github-actions" },
    open: true,
    comments: [],
    ...issue,
  }));
  const writes: string[] = [];
  const gh = (args: readonly string[], input = "") => {
    const [, action, target] = args;
    if (action === "list") {
      return JSON.stringify(issues.filter((issue) => issue.open));
    }
    writes.push(String(action));
    if (action === "create") {
      issues.push({
        number: issues.length + 1,
        title: args[args.indexOf("--title") + 1] ?? "",
        body: input,
        author: { login: "app/github-actions" },
        open: true,
        comments: [],
      });
      return "";
    }
    const issue = issues.find(({ number }) => String(number) === target)!;
    if (action === "edit") {
      issue.body = input;
    } else if (action === "comment") {
      issue.comments.push(input);
    } else if (action === "close") {
      issue.open = false;
    }
    return "";
  };
  const find = (title: string) => issues.filter((issue) => issue.title === title);
  const takeWrites = () => writes.splice(0);
  return { gh, find, takeWrites };
}
