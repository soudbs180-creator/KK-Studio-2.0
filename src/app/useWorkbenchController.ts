import { useWorkbenchLayout } from "./useWorkbenchLayout.ts";
import { useWorkbenchProject } from "./useWorkbenchProject.ts";
import { workbenchConversationActions } from "./workbenchConversationActions.ts";
import { useWorkbenchAgent } from "./useWorkbenchAgent.ts";
import { workbenchHomeSubmission } from "./workbenchHomeSubmission.ts";
import { workbenchCollectionActions } from "./workbenchCollectionActions.ts";
import { workbenchNavigation } from "./workbenchNavigation.ts";
import { useWorkbenchWorkspace } from "./useWorkbenchWorkspace.ts";
export function useWorkbenchController() {
  const layout = useWorkbenchLayout();
  const project = useWorkbenchProject(layout, () =>
    navigation.open("projects"),
  );
  const drafts = workbenchConversationActions(project);
  const bridge = useWorkbenchAgent(layout, project);
  const home = workbenchHomeSubmission(layout, project, drafts);
  const collections = workbenchCollectionActions(project);
  const navigation = workbenchNavigation(layout, project);
  const workspace = useWorkbenchWorkspace(
    layout,
    project,
    drafts,
    bridge,
    navigation,
  );
  return {
    ...layout,
    ...project,
    ...drafts,
    ...bridge,
    ...home,
    ...collections,
    ...navigation,
    ...workspace,
  };
}
export type WorkbenchController = ReturnType<typeof useWorkbenchController>;
