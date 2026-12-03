
// import '/lib/bobber/control/input/strategies/sourceProviders/entityListByConfig.js';


import bobber from '/lib/bobber/bobber.js';

import filterFields from '/lib/bobber/control/filterSorting/filterFields.js';

import { SourceProviderStrategy } from './index.js';


class EntityListByConfigSourceProviderStrategy extends SourceProviderStrategy {

	constructor( config, control ){

		super( config, control );

		config.titleInList ??= 'title';
		config.valueInList ??= 'id';

		config.dataAs ??= config.valueInList;

		config.searchFields ??= config.titleInList;

		this.searchFieldList = filterFields.parseList( config.searchFields );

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

				return this.searchFieldList.some( field => {

					return item[ field ].toLowerCase().includes( trueSearchStr );

				});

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

		return String( item?.[ this.config.titleInList ] ?? '' );

	}

	getItemValue( item ){

		return item?.[ this.config.dataAs ];

	}

	async identifyItem( id ){

		if( !id ) return {};

		let list = await this.getList();

		let item = list.find( s => String( s[ this.config.valueInList ] ) === String( id ) );

		item ??= { [ this.config.valueInList ]: id, [ this.config.titleInList ]: id };

		return item;

	}

	async findExactMatchValue( searchStr ){

		let list = await this.getList( searchStr );

		let trueSearchStr = searchStr.toLowerCase();

		let item = list.find( s => {

			let left = s[ this.config.titleInList ].toLowerCase();

			return left === trueSearchStr ;

		});

		return this.getItemValue( item );

	}

	async hydrateItems( payload ){ // Переводит идентификаторы в сущности

		if( !payload ) return null;

		let payloadIsArray = Array.isArray( payload );

		let itemIds = payloadIsArray ? payload : [ payload ];

		let promises = itemIds.map( id => this.identifyItem( id ) );

		let items = await Promise.all( promises );


		let result = payloadIsArray ? items : items[ 0 ];

		return result;

	}

}


bobber.strategies.register( 'sourceProviders:entityListByConfig', EntityListByConfigSourceProviderStrategy );

export default EntityListByConfigSourceProviderStrategy;