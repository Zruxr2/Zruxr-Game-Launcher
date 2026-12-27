// Achievements are worked out from numbers Zruxr already has. Nothing is stored for them except
// which ones you have already been told about. Loaded by the page, and by the tests in Node.
(function (root) {
  'use strict';

  // [id, name, description, tier, stat, need, unit]
  const DEFS = [
    ['hours_10', 'Warming up', 'Play for 10 hours in total.', 'bronze', 'hours', 10, 'h'],
    ['hours_50', 'Regular', 'Play for 50 hours in total.', 'bronze', 'hours', 50, 'h'],
    ['hours_100', 'Centurion', 'Play for 100 hours in total.', 'silver', 'hours', 100, 'h'],
    ['hours_250', 'Dedicated', 'Play for 250 hours in total.', 'silver', 'hours', 250, 'h'],
    ['hours_500', 'No days off', 'Play for 500 hours in total.', 'gold', 'hours', 500, 'h'],
    ['hours_1000', 'Lives here now', 'Play for 1,000 hours in total.', 'gold', 'hours', 1000, 'h'],
    ['played_5', 'Sampler', 'Play 5 different games.', 'bronze', 'played', 5, ''],
    ['played_15', 'Explorer', 'Play 15 different games.', 'silver', 'played', 15, ''],
    ['played_40', 'Connoisseur', 'Play 40 different games.', 'gold', 'played', 40, ''],
    ['owned_10', 'Starter shelf', 'Have 10 games in your library.', 'bronze', 'owned', 10, ''],
    ['owned_50', 'Collector', 'Have 50 games in your library.', 'silver', 'owned', 50, ''],
    ['owned_150', 'Archivist', 'Have 150 games in your library.', 'gold', 'owned', 150, ''],
    ['long_25', 'Hooked', 'Spend 25 hours in one game.', 'bronze', 'longest', 25, 'h'],
    ['long_100', 'Deep dive', 'Spend 100 hours in one game.', 'silver', 'longest', 100, 'h'],
    ['long_300', 'Obsessed', 'Spend 300 hours in one game.', 'gold', 'longest', 300, 'h'],
    ['finished_1', 'First finish', 'Finish a game.', 'bronze', 'finished', 1, ''],
    ['finished_5', 'Closer', 'Finish 5 games.', 'silver', 'finished', 5, ''],
    ['finished_20', 'Completionist', 'Finish 20 games.', 'gold', 'finished', 20, ''],
    ['fav_3', 'Favourites', 'Star 3 games.', 'bronze', 'favorites', 3, ''],
    ['friends_1', 'Not alone', 'Add your first friend.', 'bronze', 'friends', 1, ''],
    ['friends_5', 'Squad', 'Have 5 friends.', 'silver', 'friends', 5, ''],
    ['sources_1', 'Well stocked', 'Add a source.', 'bronze', 'sources', 1, ''],
  ];

  const TIERS = { bronze: 1, silver: 2, gold: 3 };

  // stats: { hours, played, owned, longest (hours), finished, favorites, friends, sources }
  function evaluate(stats) {
    const s = stats || {};
    return DEFS.map(([id, name, desc, tier, stat, need, unit]) => {
      const have = Math.max(0, Number(s[stat]) || 0);
      return { id, name, desc, tier, need, unit, have, done: have >= need };
    });
  }

  const api = { DEFS, TIERS, evaluate, ids: () => DEFS.map((d) => d[0]) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ZR_ACH = api;
})(typeof window !== 'undefined' ? window : globalThis);
