/*
 * ForkCast meal plans API wrapper (App.services.plans), including planned meals.
 */
(function (window) {
    'use strict';

    var App = window.App = window.App || {};
    App.services = App.services || {};

    App.services.plans = {
        // GET /plans: the caller's plans (all plans for an admin).
        list: function (params) {
            return App.api.get('/plans', params);
        },
        // GET /plans/{id}: one plan with its planned meals.
        get: function (id) {
            return App.api.get('/plans/' + encodeURIComponent(id));
        },
        // POST /plans: creates a plan.
        create: function (data) {
            return App.api.post('/plans', data);
        },
        // PUT /plans/{id}: updates a plan.
        update: function (id, data) {
            return App.api.put('/plans/' + encodeURIComponent(id), data);
        },
        // DELETE /plans/{id}: deletes a plan.
        remove: function (id) {
            return App.api.del('/plans/' + encodeURIComponent(id));
        },
        // GET /plans/{id}/shopping-list: aggregated shopping list of a plan.
        shoppingList: function (id) {
            return App.api.get('/plans/' + encodeURIComponent(id) + '/shopping-list');
        },
        // GET /plans/{id}/meals: planned meals of a plan.
        listMeals: function (planId) {
            return App.api.get('/plans/' + encodeURIComponent(planId) + '/meals');
        },
        // POST /plans/{id}/meals: adds a meal to a plan slot.
        createMeal: function (planId, data) {
            return App.api.post('/plans/' + encodeURIComponent(planId) + '/meals', data);
        },
        // PUT /planned-meals/{id}: updates a planned meal.
        updateMeal: function (id, data) {
            return App.api.put('/planned-meals/' + encodeURIComponent(id), data);
        },
        // DELETE /planned-meals/{id}: removes a planned meal.
        removeMeal: function (id) {
            return App.api.del('/planned-meals/' + encodeURIComponent(id));
        }
    };
})(window);
