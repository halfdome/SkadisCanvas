# Validation

For export or geometry changes, run the geometry tests and the actual Bambu Studio integration test (`pnpm test:bambu`). Open a representative browser-downloaded export in Bambu Studio and inspect its plate layout and first colored layers. For changes to batch layout, verify every tile appears exactly once across rectangular projects, each with at most 36 printable plates. A successful build or ZIP/XML inspection alone is insufficient. Report physical-print testing separately; never imply it was performed.

# Completion and GitHub

Always commit completed changes and push them to https://github.com/halfdome/SkadisCanvas (the user's required GitHub repository). Verify the commit is present on GitHub before reporting that the work is finished. Publishing to the Sites source repository does not replace the GitHub push. Preserve existing remote changes and never force-push without explicit authorization. If the GitHub destination is not configured or known, obtain the repository URL rather than guessing.

Publish the updated service and refresh the live page after completing the requested changes, unless the user requests local-only work.

Create focused commits with descriptive messages before running the Sites publishing helper, so publication does not create generic "Update Site source" commits. Keep the existing commit history; do not squash or rewrite published commits without explicit user authorization.

# User-facing changes

Review both the Simple and Advanced print guides with every user-facing change. Update affected instructions, illustrations, animations and examples in the same change. Keep control names, defaults, dimensions and layer counts consistent with the editor and the printed result.

Check the print instructions bundled with 3MF and ZIP downloads whenever settings, geometry, exports or printing steps change. Verify the affected guides against the actual workflow, including a non-default setting when the instructions depend on the selection.
