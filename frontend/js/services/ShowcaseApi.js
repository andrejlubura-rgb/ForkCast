/*
 * ForkCast public showcase API wrapper (App.services.showcase) for guests on the home page.
 * silent skips the global error toast: the home page just hides the section that failed.
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};
    App.services = App.services || {};

    App.services.showcase = {
        // GET /public/recipes/recent: the newest recipes as public showcase cards.
        recent: function (limit) {
            return App.api.get('/public/recipes/recent', { limit: limit }, { silent: true });
        },
        // GET /public/meal-of-the-day: one cached TheMealDB meal for the public home page.
        mealOfTheDay: function () {
            return App.api.get('/public/meal-of-the-day', null, { silent: true });
        }
    };
})(window);
