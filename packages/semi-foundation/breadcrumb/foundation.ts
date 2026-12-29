import BaseFoundation, { DefaultAdapter } from '../base/foundation';
import isEnterPress from '../utils/isEnterPress';
import { BreadcrumbItemInfo, Route } from './itemFoundation';
export interface BreadcrumbAdapter<P = Record<string, any>, S = Record<string, any>> extends DefaultAdapter<P, S> {
    notifyClick: (itemInfo: BreadcrumbItemInfo, event: any) => void;
    expandCollapsed: (clickEvent?: any) => void
}

export default class BreadcrumbFoundation<P = Record<string, any>, S = Record<string, any>> extends BaseFoundation<BreadcrumbAdapter<P, S>, P, S> {

    constructor(adapter: BreadcrumbAdapter<P, S>) {
        super({ ...adapter });
    }

    handleClick(info: BreadcrumbItemInfo, event: any) {
        this._adapter.notifyClick(info, event);
    }

    handleExpand(clickEvent: any) {
        this._adapter.expandCollapsed(clickEvent);
    }

    /**
     * A11y: simulate clear button click
     */
    handleExpandEnterPress(keyboardEvent: any) {
        if (isEnterPress(keyboardEvent)) {
            this.handleExpand(keyboardEvent);
        }
    }

    getSemanticState() {
        return { collapsed: Boolean(this.getState('isCollapsed')) };
    }

    getSemanticRouteItems(routes: Array<Route>, activeIndex: number | undefined, getNameText: (name: any) => string | undefined) {
        const gen = this.genRoutes(routes);
        return gen.map((route: Route, index: number) => ({
            index,
            name: getNameText(route.name),
            path: route.path,
            href: route.href,
            active: activeIndex !== undefined ? activeIndex === index : index === gen.length - 1,
        }));
    }

    resolveRouteIndex(routes: Array<Route>, params: Record<string, any> | undefined, getNameText: (name: any) => string | undefined): number {
        const gen = this.genRoutes(routes);
        const idx =
            typeof params?.index === 'number'
                ? params.index
                : gen.findIndex(
                    (r: Route) =>
                        r.path === params?.path ||
                        r.href === params?.href ||
                        getNameText(r.name) === (params?.name ?? params?.label)
                );
        if (idx < 0 || idx >= gen.length) {
            throw new Error(`Breadcrumb item not found: ${JSON.stringify(params)}`);
        }
        return idx;
    }

    genRoutes(routes: Array<Route>) {
        return routes.map(route => {
            if (typeof route !== 'object') {
                return {
                    name: route,
                    _origin: {
                        name: route
                    }
                };
            }
            let config: Record<string, any> = {};
            config._origin = route;
            return { ...config, ...route };
        });
    }
}