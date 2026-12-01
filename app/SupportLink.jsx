import Heart from 'lucide-react/icons/heart';

export default function SupportLink({iconOnly=false}){
 return <a className={`support-link${iconOnly?' support-link-icon':''}`} href="https://buymeacoffee.com/halfdome" target="_blank" rel="noopener noreferrer" aria-label="Support Skadis Canvas on Buy Me a Coffee (opens in a new tab)" title={iconOnly?'Support Skadis Canvas':undefined}><Heart size={iconOnly?20:17} aria-hidden="true"/>{!iconOnly&&'Support Skadis Canvas'}</a>;
}
