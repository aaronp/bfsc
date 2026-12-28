.DEFAULT_GOAL := help
.PHONY: help setup build native test typecheck test-corpus test-install rebuild dev site site-build e2e-site bump-patch bump-minor bump-major publish
RUN := bun --no-env-file

help:
	@grep -hE '^[a-z][a-z0-9 -]*:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{ printf "  %-38s %s\n", $$1, $$2 }'

setup: ## install the npm packages, and say what is missing to build the compiler
	@./scripts/setup.sh

build: ## app/ (Blood) to bfsc.wasm; commit the result
	./build.sh

native: ## the bfsc command as one native program, in dist/native
	./native.sh

typecheck:
	@node_modules/.bin/tsc -p .

test: typecheck ## the package, the command and the comparison with solc (about a minute, longer the first time)
	$(RUN) test test/bfsc.test.ts test/cli.test.ts
	./test/run.sh

test-corpus: ## the same with Solady, Solmate, Uniswap v4 and Aave (fetched the first time)
	./test/corpus.sh

test-install: native ## install.sh against a made-up release
	./test/install.sh

rebuild: ## bfsc.wasm from its source on Linux, in Docker, compared byte for byte (1.2 GB the first time)
	docker run --rm -v "$(CURDIR):/repo:ro" -v bfsc-tools:/tools -e TOOLS=/tools ubuntu:24.04 \
	  bash -c 'apt-get update -qq && apt-get install -yqq curl zstd ca-certificates libstdc++6 zlib1g >/dev/null && /repo/rebuild.sh'

dev site: ## the playground on http://localhost:5180
	$(RUN) site/build.ts --serve

site-build: ## the playground, into dist/site
	$(RUN) site/build.ts

e2e-site: site-build ## the playground in a browser
	$(RUN) test site/e2e.test.ts

bump-patch bump-minor bump-major: ## the next version, committed and tagged; push it with its tag to release it
	@git diff --quiet && git diff --cached --quiet || { echo 'Commit or stash your changes first.'; exit 1; }
	@v=$$($(RUN) scripts/bump.ts $(@:bump-%=%)) && ./build.sh && git commit -qam "Release $$v" && git tag -a "v$$v" -m "bfsc $$v" && \
	  echo "v$$v. git push --follow-tags makes the GitHub release; make publish puts it on npm."

publish: ## LIVE: test everything and publish to npm. Run by a person, never by CI or an agent
	@git diff --quiet && git diff --cached --quiet || { echo 'Commit or stash your changes first.'; exit 1; }
	@v=$$($(RUN) scripts/bump.ts check) && [ "$$(git describe --tags --exact-match 2>/dev/null)" = "v$$v" ] || { echo 'HEAD is not a tagged release: make bump-patch, bump-minor or bump-major first.'; exit 1; }
	@v=$$($(RUN) scripts/bump.ts check) && ! npm view "@pritzlaff/bfsc@$$v" version 2>/dev/null | grep -q . || { echo 'npm already has this version.'; exit 1; }
	$(MAKE) build native test test-corpus
	@git diff --quiet || { echo 'The build changed bfsc.wasm: commit it and release again.'; exit 1; }
	$(RUN) run build
	npm publish --access public
