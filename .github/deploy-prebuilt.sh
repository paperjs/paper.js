#!/bin/bash
#
# Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
# http://paperjs.org/
#
# Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
# http://juerglehni.com/ & https://puckey.studio/
#
# Distributed under the MIT license. See LICENSE file for details.
#
# All rights reserved.

# Publish the build of the current commit to the prebuilt/dist (the zip) and
# prebuilt/module (the package as npm publishes it) branches. Runs on GitHub
# Actions, after `pnpm build:docs` and `pnpm zip` built the library, the docs and
# the zip.

set -e

TARGET="commit ${GITHUB_SHA}"

git config user.name "Paper.js Bot"
git config user.email "bot@paperjs.org"

# Prepare the zip and the package in a temporary folder, the package without
# installing the git hooks when it is installed from git:
TMP=$(mktemp -d)
mv dist/paperjs.zip $TMP/
npm pack --ignore-scripts --pack-destination $TMP
tar -xzf $TMP/paper-*.tgz -C $TMP
(cd $TMP/package && npm pkg delete scripts.prepare)
# Reset the branch so we can switch to prebuilt/dist and prebuilt/module after.
git clean -fdx --quiet # Remove all ignored and untracked files from the build.
git checkout -- . # Reset all tracked files to the original state.

# Create a new orphaned prebuilt/dist branch with the zip, and push it with
# --force since we're always overriding the previous built version.
git checkout --orphan prebuilt/dist
git rm -rf --quiet .
mv $TMP/paperjs.zip .
git add paperjs.zip
git commit -m "Prebuilt package for ${TARGET}"
git push -u origin prebuilt/dist --force

# Replace the content of the prebuilt/module branch with the package. Git
# creates the diffs, including the files that the package no longer has.
git fetch origin +refs/heads/prebuilt/module:refs/remotes/origin/prebuilt/module
git checkout -b prebuilt/module -t origin/prebuilt/module
git rm -rf --quiet .
mv $TMP/package/* .
git add --all .
git commit -m "Prebuilt module for ${TARGET}"
git push -u origin prebuilt/module
rm -rf $TMP
