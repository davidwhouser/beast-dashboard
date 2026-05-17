import { useState } from 'react'
import { Flame, BookmarkPlus, BookmarkCheck } from 'lucide-react'

const VIRALITY_STYLE = {
  'Insane':    'bg-red-100 text-red-700 border-red-200',
  'Very High': 'bg-orange-100 text-orange-700 border-orange-200',
  'High':      'bg-amber-100 text-amber-700 border-amber-200',
}

const PLATFORM_STYLE = {
  IG:     'bg-pink-50 text-pink-600',
  TikTok: 'bg-cyan-50 text-cyan-600',
  YT:     'bg-red-50 text-red-600',
}

const VIRAL_LIST = [
  {
    id: 1,
    format: 'The World Record Breakdown',
    virality: 'Insane',
    platforms: ['YT', 'IG', 'TikTok'],
    hook: '"I broke the world record in archery twice. Here\'s the exact training, mindset, and gear I used the week before each one."',
    why: 'You\'re the only person on earth who can make this video. No one can copy it, everyone will watch it, and it signals authority to every new follower who finds you. This is your unfair advantage — use it before someone else tells your story.',
    pillars: ['Personal Brand', 'Education'],
  },
  {
    id: 2,
    format: 'The Honest Miss',
    virality: 'Very High',
    platforms: ['IG', 'TikTok'],
    hook: '"I missed a 160-inch whitetail at 28 yards. I\'m going to show you exactly what went wrong — and why I\'m grateful it happened."',
    why: 'Every hunting creator shows the kill. Almost none of them show the miss with the raw emotional reaction. Vulnerability is the fastest way to build a loyal audience. Comments and shares go through the roof because people have been there.',
    pillars: ['Personal Brand', 'Hunting'],
  },
  {
    id: 3,
    format: 'Gear Tier List',
    virality: 'Very High',
    platforms: ['IG', 'TikTok', 'YT'],
    hook: '"I\'ve shot every major broadhead on the market. Here\'s my honest tier list — some of these answers will surprise you."',
    why: 'Opinion-based content drives insane comment volume because people always disagree. Tier lists get rewatched and screenshot-shared. Your credibility as a world record holder makes your tier list carry more weight than anyone else\'s.',
    pillars: ['Product Demo', 'Education'],
  },
  {
    id: 4,
    format: 'Budget vs. Pro Setup',
    virality: 'Very High',
    platforms: ['IG', 'TikTok', 'YT'],
    hook: '"$250 bowhunting setup vs. my $3,500 setup — I hunted with both this season. Does the price tag actually matter?"',
    why: 'Reaches beginners who can\'t afford premium gear AND gear heads who want to justify their setup. Both sides share it. Watch time is extremely high because the answer is never obvious. Also great for Beast Broadheads placement naturally.',
    pillars: ['Education', 'Product Demo'],
  },
  {
    id: 5,
    format: 'Family First Hunt',
    virality: 'High',
    platforms: ['IG', 'TikTok'],
    hook: '"I took my wife / my kid on their first bow hunt. Here\'s what actually happened."',
    why: 'Family crossover content reaches two audiences at once — hunting community + family/lifestyle crowd. Emotional moments (good or bad) go viral fast. These posts often become the ones followers reference for years.',
    pillars: ['Family', 'Hunting'],
  },
  {
    id: 6,
    format: 'Things They Don\'t Show You',
    virality: 'Very High',
    platforms: ['IG', 'TikTok'],
    hook: '"What bowhunting influencers don\'t post: 14 sits, zero deer, one full mental breakdown in the blind."',
    why: 'The most powerful content trend right now is radical authenticity. Every highlight-reel creator gets ignored. Show the reality of your process — the failed hunts, the doubt, the grind — and your audience will feel like they know you personally.',
    pillars: ['Personal Brand', 'Hunting'],
  },
  {
    id: 7,
    format: 'The Decision Moment',
    virality: 'High',
    platforms: ['IG', 'TikTok', 'YT'],
    hook: '"The biggest deer of my life stepped out at 52 yards. Here\'s why I didn\'t shoot — and what that decision cost me."',
    why: 'Tension + an outcome = compulsive viewing. The algorithm rewards full watch-through rates, and \'did he shoot or not\' keeps people locked in. These are the clips people send friends. Works as a short clip or long YT story.',
    pillars: ['Hunting', 'Personal Brand'],
  },
  {
    id: 8,
    format: '4AM Morning Routine (Rut Season)',
    virality: 'High',
    platforms: ['IG', 'TikTok'],
    hook: '"My 4am morning routine during whitetail rut — every detail, unfiltered."',
    why: 'Aspirational lifestyle content performs year-round because people romanticize the hunting life. It\'s cheap to film (just your morning), gets great watch-through, and every new follower who sees it immediately understands who you are.',
    pillars: ['Hunting', 'Fitness & Grind'],
  },
  {
    id: 9,
    format: 'I Copied [Famous Hunter]\'s Exact Method',
    virality: 'Very High',
    platforms: ['YT', 'TikTok'],
    hook: '"I hunted exactly like Cameron Hanes for 30 days — his fitness plan, his gear, his strategy. Here\'s what happened."',
    why: 'Name recognition of the other creator drives search traffic AND their audience crossover. Experiment formats have a built-in narrative arc. Their fans share it, your fans watch it, and it hits the algorithm from two directions at once.',
    pillars: ['Fitness & Grind', 'Hunting'],
  },
  {
    id: 10,
    format: 'Behind Beast Broadheads',
    virality: 'High',
    platforms: ['YT', 'IG'],
    hook: '"Here\'s how we actually design and test a broadhead before it ever touches an animal — the process nobody shows."',
    why: 'Behind-the-scenes product content builds brand trust at scale. Your audience wants to know the obsession behind the product. It positions Beast as a founder-led brand, not a faceless company — and that story is worth millions in marketing.',
    pillars: ['Behind the Business', 'Product Demo'],
  },
]

export default function ViralWatch() {
  const [saved, setSaved] = useState(() => {
    try { return JSON.parse(localStorage.getItem('viral_saved') || '{}') } catch { return {} }
  })

  function toggleSaved(id) {
    setSaved(prev => {
      const next = { ...prev, [id]: !prev[id] }
      localStorage.setItem('viral_saved', JSON.stringify(next))
      return next
    })
  }

  const savedCount = Object.values(saved).filter(Boolean).length

  return (
    <div className="p-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center shrink-0">
            <Flame size={20} className="text-orange-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Viral Watch</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              10 formats crushing it in hunting, archery & personal brand right now — study these, then make them yours
            </p>
          </div>
        </div>
        {savedCount > 0 && (
          <span className="text-xs bg-violet-100 text-violet-700 font-semibold px-3 py-1.5 rounded-full">
            {savedCount} saved
          </span>
        )}
      </div>

      {/* List */}
      <div className="space-y-4">
        {VIRAL_LIST.map((item, i) => (
          <div
            key={item.id}
            className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-shadow overflow-hidden ${
              saved[item.id] ? 'border-violet-200' : 'border-gray-100'
            }`}
          >
            <div className="p-5">
              <div className="flex items-start gap-4">
                {/* Number */}
                <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 shrink-0 mt-0.5">
                  {i + 1}
                </div>

                <div className="flex-1 min-w-0">
                  {/* Title row */}
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <h3 className="font-bold text-gray-900 text-base">{item.format}</h3>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${VIRALITY_STYLE[item.virality]}`}>
                      {item.virality}
                    </span>
                    <div className="flex gap-1 ml-auto">
                      {item.platforms.map(p => (
                        <span key={p} className={`text-xs font-medium px-2 py-0.5 rounded-full ${PLATFORM_STYLE[p] ?? 'bg-gray-100 text-gray-500'}`}>
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Hook */}
                  <div className="bg-amber-50 border-l-2 border-amber-400 rounded-r-xl px-4 py-2.5 mb-3">
                    <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide mb-1">Hook</p>
                    <p className="text-sm text-amber-900 italic leading-relaxed">{item.hook}</p>
                  </div>

                  {/* Why it works */}
                  <p className="text-sm text-gray-600 leading-relaxed mb-3">{item.why}</p>

                  {/* Pillars + Save */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex gap-1 flex-wrap">
                      {item.pillars.map(p => (
                        <span key={p} className="text-xs text-violet-600 bg-violet-50 px-2.5 py-0.5 rounded-full font-medium">
                          {p}
                        </span>
                      ))}
                    </div>
                    <button
                      onClick={() => toggleSaved(item.id)}
                      className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl transition-all ${
                        saved[item.id]
                          ? 'bg-violet-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-violet-50 hover:text-violet-700'
                      }`}
                    >
                      {saved[item.id]
                        ? <><BookmarkCheck size={12} /> Saved</>
                        : <><BookmarkPlus size={12} /> Save idea</>
                      }
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 p-4 bg-gray-50 rounded-2xl border border-gray-100 text-center">
        <p className="text-xs text-gray-400">
          Based on viral patterns in hunting, archery, and personal brand content. Refresh your list every 30–60 days as formats evolve. The best creators adapt fast.
        </p>
      </div>
    </div>
  )
}
