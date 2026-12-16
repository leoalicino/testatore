export function createStrictExpect(expect) {
  let incomplete = 0;
  const strict = new Proxy(expect, {
    apply(target, thisArg, args) {
      incomplete++;
      let completed = false;
      return new Proxy(Reflect.apply(target, thisArg, args), {
        get(assertion, property) {
          if (!completed && property !== 'then') {
            completed = true;
            incomplete--;
          }
          return Reflect.get(assertion, property);
        },
      });
    },
  });
  const takeIncomplete = () => {
    const count = incomplete;
    incomplete = 0;
    return count;
  };
  return { expect: strict, takeIncomplete };
}
