import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const home=path.join(os.homedir(),'.ssh','deebuff_omarchy.pub')
const key=fs.readFileSync(home,'utf8').trim()
if(!/^ssh-ed25519 [A-Za-z0-9+/=]+ deebuff-projects$/.test(key))throw Error('Check public key')
const code=fs.readFileSync(new URL('host.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n')
const hash=createHash('sha256').update(code).digest('hex')
const script=[
'# DEEBUFF-SERVER-V1',
'set -eu',
'umask 077',
'cd "$HOME"',
'node=$(command -v node)',
'[[ "$node" =~ ^/[a-zA-Z0-9_./-]+$ ]]',
'command -v git >/dev/null',
'base=.local/share/deebuff',
'mkdir -p "$base" .ssh',
'test ! -L .ssh/authorized_keys',
'file=$(mktemp "$base/install.XXXXXX")',
"echo '"+gzipSync(code).toString('base64')+"' | base64 -d | gzip -d > $file",
'echo "'+hash+'  $file" | sha256sum -c -',
'mv "$file" "$base/host-'+hash.slice(0,12)+'.mjs"',
'line=\'restrict,command="\''+'"$node"'+ '\' .local/share/deebuff/host-'+hash.slice(0,12)+'.mjs" '+key+'\'',
'if ! grep -Fqx "$line" .ssh/authorized_keys 2>/dev/null; then',
' if grep -Fq "'+key.split(' ')[1]+'" .ssh/authorized_keys 2>/dev/null; then echo "Key already assigned"; exit 1; fi',
' printf "\\n%s\\n" "$line" >> .ssh/authorized_keys',
'fi',
'echo "Paired as $(id -un)"',
'get(){ curl -qfsS --max-time 10 -K "$HOME/.config/deebuff/alienware.curl" "$@"; }',
'url=$(get https://10.0.0.184:47832/desktop | grep -oE "https://10[.]0[.]0[.]184:47832/result/[0-9a-f]{32}" | tail -1)',
'if [[ -n "$url" ]]; then get --data-binary "DONE Studio user $(id -un)" "$url"; fi',
'# END-DEEBUFF-SERVER'
].join('\n')
if(script.length>5000)throw Error('Too long '+script.length)
export const card={project:'Deebuff server pairing',task:script}
