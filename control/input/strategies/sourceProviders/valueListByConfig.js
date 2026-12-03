
// import '/lib/bobber/control/input/strategies/sourceProviders/valueListByConfig.js';


import bobber from '/lib/bobber/bobber.js';

import { SourceProviderStrategy } from './index.js';


class ValueListByConfigSourceProviderStrategy extends SourceProviderStrategy{

	constructor( config, control ){

		super( config, control );

		this.pathData = config.pathData;

		this.opts = config.opts ?? control.opts ?? {};

    }

	get filteredList(){

		return this.config.list ?? this.control.prop.list ?? [];

	}

	async getList( searchStr ){

		let { filteredList } = this;

		if( filteredList.length === 0 ) return [];


		// Фильтрация списка
		if( searchStr ){

			let trueSearchStr = searchStr.toLowerCase();

			filteredList = filteredList.filter( item => {

				return item.toLowerCase().includes( trueSearchStr );

			});

		}


		// Пагинация списка
		if( this.pageSize !== null ){

			let startOffset = ( this.currentPage - 1 ) * this.pageSize;

			let endOffset = startOffset + this.pageSize;

			this.allPages = Math.ceil( filteredList.length / this.pageSize ) || 1;

			return filteredList.slice( startOffset, endOffset );

		}


		return filteredList;

	}


	getItemPresent( item ){

		return String( item ?? '' );

	}

	getItemValue( item ){

		return item;

	}


	async identifyItem( value ){

		return value;

	}

	async findExactMatchValue( searchStr ){

		let list = await this.getList( searchStr );

		let item = list.find( s => s === searchStr );

		return this.getItemValue( item );

	}

}

bobber.strategies.register( 'sourceProviders:valueListByConfig',  ValueListByConfigSourceProviderStrategy );

export default ValueListByConfigSourceProviderStrategy;