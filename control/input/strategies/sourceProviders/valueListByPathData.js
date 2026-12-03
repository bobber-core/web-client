
// import '/lib/bobber/control/input/strategies/sourceProviders/valueListByPathData.js';


import bobber from '/lib/bobber/bobber.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import ValueListByConfigSourceProviderStrategy from './valueListByConfig.js';


class ValueListByPathDataSourceProviderStrategy extends ValueListByConfigSourceProviderStrategy {


	constructor( config, control ){

		super( config, control );

		this.pathData = config.pathData;

		// this.opts = config.opts ?? control.opts ?? {}; // -- 2026-11-19

    }


	get filteredList(){

		// -+ 2026-11-19
		//return valueByPath.get( this.opts, this.pathData, [] );

		let opts = this.config.opts ?? this.control?.opts ?? {};

		return valueByPath.get( opts, this.pathData, [] );

		// -+ 2026-11-19

	}

	// В EntityListByPathData и ValueListByPathData:
	switchOpts( newOpts, withDependencies, applyCallbacks ){

		if( withDependencies && !this.config.opts && this.pathData ){

			let list = valueByPath.get( this.control.opts, this.pathData, [] );

			applyCallbacks.push( () => {

				valueByPath.set( newOpts, this.pathData, list );

			});

		}

	}

}

bobber.strategies.register( 'sourceProviders:valueListByPathData',  ValueListByPathDataSourceProviderStrategy );

export default ValueListByPathDataSourceProviderStrategy;