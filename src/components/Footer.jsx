import { ExternalLink, Github, Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import BrandLogo from './icons/BrandLogo';
import { ALL_TOOLS } from './RelatedTools';

export default function Footer() {
  return (
    <footer className="w-full border-t border-white/10 bg-card/50 pt-16 pb-8 px-4 mt-20">
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-4">
          <Link to="/" className="flex items-center gap-2.5 group">
            <BrandLogo className="w-8 h-8 group-hover:scale-105 transition-transform" />
            <span className="text-xl font-extrabold tracking-tight text-white font-display">PdfNest</span>
          </Link>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Fast, privacy-first online tools for students and professionals. Every conversion runs locally inside your browser — zero server uploads.
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Zero Document Storage</span>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider mb-5 text-white">Popular Tools</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            {ALL_TOOLS.slice(0, 6).map((tool) => (
              <li key={tool.id}>
                <Link to={tool.path} className="hover:text-primary transition-colors">
                  {tool.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider mb-5 text-white">Resources & Info</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            <li><Link to="/all-tools/" className="hover:text-primary transition-colors font-medium text-primary">All {ALL_TOOLS.length} Free Tools</Link></li>
            <li><Link to="/blog/" className="hover:text-primary transition-colors">Blog & Guides</Link></li>
            <li><Link to="/about/" className="hover:text-primary transition-colors">About Privacy Architecture</Link></li>
            <li><Link to="/privacy/" className="hover:text-primary transition-colors">Privacy Policy</Link></li>
            <li><Link to="/terms/" className="hover:text-primary transition-colors">Terms of Service</Link></li>
            <li><Link to="/contact/" className="hover:text-primary transition-colors">Contact Us</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider mb-5 text-white">Connect</h2>
          <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
            Built to keep document productivity simple, free, and confidential across desktop and mobile.
          </p>
          <div className="flex gap-3">
            <a
              href="https://sayedulmarsalin.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
              aria-label="Developer Portfolio"
              title="Portfolio"
            >
              <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </a>
            <a
              href="https://github.com/sayedulmorsalin"
              target="_blank"
              rel="noopener noreferrer"
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
              aria-label="GitHub Profile"
              title="GitHub"
            >
              <Github className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </a>
            <a
              href="mailto:sayadulmorsalin123@gmail.com"
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
              aria-label="Email PdfNest Support"
              title="Email"
            >
              <Mail className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </a>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-muted-foreground">
        <p>© {new Date().getFullYear()} PdfNest. All rights reserved.</p>
        <p>100% Client-Side Browser Processing • Free Without Limits</p>
      </div>
    </footer>
  );
}
