/**
 * B-Tree Node for indexing
 */
interface BTreeNode<K, V> {
  keys: K[];
  values: V[];
  children: BTreeNode<K, V>[];
  isLeaf: boolean;
}

/**
 * Simple B-Tree implementation for database indexing
 */
export class BTree<K, V> {
  private root: BTreeNode<K, V>;
  private order: number; // Maximum number of children per node
  private comparator: (a: K, b: K) => number;

  constructor(order: number = 4, comparator?: (a: K, b: K) => number) {
    this.order = order;
    this.comparator = comparator || this.defaultComparator;
    this.root = this.createNode(true);
  }

  private defaultComparator(a: K, b: K): number {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }

  private createNode(isLeaf: boolean): BTreeNode<K, V> {
    return {
      keys: [],
      values: [],
      children: [],
      isLeaf,
    };
  }

  /**
   * Insert a key-value pair into the B-Tree
   */
  insert(key: K, value: V): void {
    const root = this.root;

    if (root.keys.length === this.order - 1) {
      // Root is full, need to split
      const newRoot = this.createNode(false);
      newRoot.children.push(root);
      this.splitChild(newRoot, 0);
      this.root = newRoot;
      this.insertNonFull(newRoot, key, value);
    } else {
      this.insertNonFull(root, key, value);
    }
  }

  private insertNonFull(node: BTreeNode<K, V>, key: K, value: V): void {
    let i = node.keys.length - 1;

    if (node.isLeaf) {
      // Find position and insert
      while (i >= 0 && this.comparator(key, node.keys[i]) < 0) {
        i--;
      }

      // Check for duplicate key
      if (i >= 0 && this.comparator(key, node.keys[i]) === 0) {
        node.values[i] = value; // Update existing
        return;
      }

      node.keys.splice(i + 1, 0, key);
      node.values.splice(i + 1, 0, value);
    } else {
      // Find child to descend into
      while (i >= 0 && this.comparator(key, node.keys[i]) < 0) {
        i--;
      }
      i++;

      if (node.children[i].keys.length === this.order - 1) {
        this.splitChild(node, i);
        if (this.comparator(key, node.keys[i]) > 0) {
          i++;
        }
      }

      this.insertNonFull(node.children[i], key, value);
    }
  }

  private splitChild(parent: BTreeNode<K, V>, index: number): void {
    const fullChild = parent.children[index];
    const mid = Math.floor((this.order - 1) / 2);
    const newChild = this.createNode(fullChild.isLeaf);

    // Move upper half of keys/values to new child
    newChild.keys = fullChild.keys.splice(mid + 1);
    newChild.values = fullChild.values.splice(mid + 1);

    if (!fullChild.isLeaf) {
      newChild.children = fullChild.children.splice(mid + 1);
    }

    // Move middle key to parent
    const midKey = fullChild.keys.pop()!;
    const midValue = fullChild.values.pop()!;

    parent.keys.splice(index, 0, midKey);
    parent.values.splice(index, 0, midValue);
    parent.children.splice(index + 1, 0, newChild);
  }

  /**
   * Search for a key in the B-Tree
   */
  search(key: K): V | undefined {
    return this.searchNode(this.root, key);
  }

  private searchNode(node: BTreeNode<K, V>, key: K): V | undefined {
    let i = 0;

    while (i < node.keys.length && this.comparator(key, node.keys[i]) > 0) {
      i++;
    }

    if (i < node.keys.length && this.comparator(key, node.keys[i]) === 0) {
      return node.values[i];
    }

    if (node.isLeaf) {
      return undefined;
    }

    return this.searchNode(node.children[i], key);
  }

  /**
   * Delete a key from the B-Tree
   */
  delete(key: K): boolean {
    const result = this.deleteFromNode(this.root, key);

    // If root is empty and has children, make first child the new root
    if (this.root.keys.length === 0 && !this.root.isLeaf) {
      this.root = this.root.children[0];
    }

    return result;
  }

  private deleteFromNode(node: BTreeNode<K, V>, key: K): boolean {
    let i = 0;

    while (i < node.keys.length && this.comparator(key, node.keys[i]) > 0) {
      i++;
    }

    if (i < node.keys.length && this.comparator(key, node.keys[i]) === 0) {
      if (node.isLeaf) {
        node.keys.splice(i, 1);
        node.values.splice(i, 1);
        return true;
      }
      // For internal nodes, replace with predecessor
      const predecessor = this.getPredecessor(node, i);
      node.keys[i] = predecessor.key;
      node.values[i] = predecessor.value;
      return this.deleteFromNode(node.children[i], predecessor.key);
    }

    if (node.isLeaf) {
      return false;
    }

    return this.deleteFromNode(node.children[i], key);
  }

  private getPredecessor(node: BTreeNode<K, V>, index: number): { key: K; value: V } {
    let current = node.children[index];
    while (!current.isLeaf) {
      current = current.children[current.children.length - 1];
    }
    return {
      key: current.keys[current.keys.length - 1],
      value: current.values[current.values.length - 1],
    };
  }

  /**
   * Range query: find all values where minKey <= key <= maxKey
   */
  range(minKey: K, maxKey: K): V[] {
    const results: V[] = [];
    this.rangeSearch(this.root, minKey, maxKey, results);
    return results;
  }

  private rangeSearch(node: BTreeNode<K, V>, minKey: K, maxKey: K, results: V[]): void {
    let i = 0;

    while (i < node.keys.length) {
      if (!node.isLeaf && this.comparator(minKey, node.keys[i]) <= 0) {
        this.rangeSearch(node.children[i], minKey, maxKey, results);
      }

      if (
        this.comparator(node.keys[i], minKey) >= 0 &&
        this.comparator(node.keys[i], maxKey) <= 0
      ) {
        results.push(node.values[i]);
      }

      if (this.comparator(node.keys[i], maxKey) > 0) {
        break;
      }

      i++;
    }

    if (!node.isLeaf && i < node.children.length) {
      this.rangeSearch(node.children[i], minKey, maxKey, results);
    }
  }

  /**
   * Get all key-value pairs in order
   */
  inOrder(): Array<{ key: K; value: V }> {
    const results: Array<{ key: K; value: V }> = [];
    this.inOrderTraverse(this.root, results);
    return results;
  }

  private inOrderTraverse(node: BTreeNode<K, V>, results: Array<{ key: K; value: V }>): void {
    for (let i = 0; i < node.keys.length; i++) {
      if (!node.isLeaf) {
        this.inOrderTraverse(node.children[i], results);
      }
      results.push({ key: node.keys[i], value: node.values[i] });
    }

    if (!node.isLeaf && node.children.length > node.keys.length) {
      this.inOrderTraverse(node.children[node.keys.length], results);
    }
  }

  /**
   * Get the number of entries in the tree
   */
  size(): number {
    return this.countEntries(this.root);
  }

  private countEntries(node: BTreeNode<K, V>): number {
    let count = node.keys.length;
    for (const child of node.children) {
      count += this.countEntries(child);
    }
    return count;
  }

  /**
   * Clear all entries
   */
  clear(): void {
    this.root = this.createNode(true);
  }
}

/**
 * Index manager using B-Trees for fast lookups
 */
export class IndexManager {
  private indexes: Map<string, BTree<unknown, number[]>> = new Map();

  createIndex(tableName: string, columnName: string): BTree<unknown, number[]> {
    const key = `${tableName}.${columnName}`;
    const btree = new BTree<unknown, number[]>();
    this.indexes.set(key, btree);
    return btree;
  }

  getIndex(tableName: string, columnName: string): BTree<unknown, number[]> | undefined {
    return this.indexes.get(`${tableName}.${columnName}`);
  }

  dropIndex(tableName: string, columnName: string): boolean {
    return this.indexes.delete(`${tableName}.${columnName}`);
  }

  /**
   * Add a row index entry
   */
  addEntry(tableName: string, columnName: string, value: unknown, rowIndex: number): void {
    const btree = this.getIndex(tableName, columnName);
    if (btree) {
      const existing = btree.search(value) || [];
      existing.push(rowIndex);
      btree.insert(value, existing);
    }
  }

  /**
   * Find row indexes by value
   */
  findRows(tableName: string, columnName: string, value: unknown): number[] {
    const btree = this.getIndex(tableName, columnName);
    if (btree) {
      return btree.search(value) || [];
    }
    return [];
  }
}
