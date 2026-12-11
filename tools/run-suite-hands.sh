#!/bin/bash
# the existing Keatland suite against the smithy-hands build (preview on 4531)
cd /workspace/keatland-3d-hands
U=http://127.0.0.1:4531/
run() { name=$1; shift; echo "=== $name"; timeout 1500 node "$@" > /tmp/suite-hands/$name.log 2>&1; echo "exit $?"; grep -cE "^(FAIL|fail|✗)|FAIL " /tmp/suite-hands/$name.log; }
mkdir -p /tmp/suite-hands
run grabbable tools/test-grabbable.mjs
run fun-escape tools/test-fun-escape.mjs $U
run fun-move tools/test-fun-move.mjs $U
run oddities-adapter tools/test-oddities-adapter.mjs $U
run yardhand-spawn tools/test-yardhand-spawn.mjs $U
sed 's#http://localhost:4180/#'$U'#' tools/test-warp-walls.mjs > tools/.ww.tmp.mjs; run warp-walls tools/.ww.tmp.mjs; rm -f tools/.ww.tmp.mjs
run props tools/test-props.mjs $U
run release tools/test-release.mjs $U
run slap tools/test-slap.mjs $U
run stuck tools/test-stuck.mjs $U
run toad-nav tools/test-toad-nav.mjs $U
run touch-interact tools/test-touch-interact.mjs $U
run phone-controls tools/test-phone-controls.mjs $U
run oddities-desktop tools/test-oddities.mjs $U desktop
run oddities-mobile tools/test-oddities.mjs $U mobile
run encounters tools/test-encounters.mjs $U?intro=0
run field-guide3 tools/test-field-guide3.mjs $U?q=mobile
run music tools/test-music.mjs desktop $U
run fp-body tools/test-fp-body.mjs desktop /tmp/fp $U
run photos tools/test-photos.mjs desktop /tmp/gt $U
run mobile tools/test-mobile.mjs mobile /tmp/mt $U
run cemetery tools/test-cemetery.mjs $U /tmp/cem all
run diag tools/test-diag.mjs $U
run smithy tools/test-smithy.mjs $U all
echo SUITE DONE
